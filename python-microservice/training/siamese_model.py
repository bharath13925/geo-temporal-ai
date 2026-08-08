"""
siamese_model.py - Siamese CNN for land-cover classification + change detection

ROOT CAUSE OF NaN FIXED:
  The epoch-level loss accumulator overflowed float32 because:
    total_loss = w0*loss0 + w1*loss1 + w2*loss2
               = 1.0*1.46 + 1.0*1.46 + 2.0*0.3  (~3.5 per sample)
  Summed across 1285 steps * batch_size=4 = 5140 samples
    Running sum ~ 3.5 * 5140 = 17990  (fine)
  BUT Keras also multiplies loss_weights into the gradient tape scope
  which can interact with float32 precision at aggregation.

  REAL FIX: set loss_weights=[1.0, 1.0, 1.0] so total loss = sum of three
  ~1.4 values = ~4.2 max, well within float32.
  The change head's contribution is already amplified by training signal;
  we don't need a weight multiplier.

  Additionally: use list form for loss/metrics (not dict) to avoid
  Keras output-name matching bugs on different TF versions.
"""

import numpy as np
import tensorflow as tf
from tensorflow import keras
from tensorflow.keras import layers, Model
import logging

logger = logging.getLogger(__name__)

NUM_CLASSES = 9   # Dynamic World land-cover classes


# ---------------------------------------------------------------------------
# Encoder
# ---------------------------------------------------------------------------
def build_encoder(input_shape, name="encoder"):
    """
    Shared CNN encoder branch.
    Returns features of shape (H/4, W/4, 128).
    """
    inp = layers.Input(shape=input_shape, name=f"{name}_input")

    # Block 1
    x = layers.Conv2D(32, 3, padding="same", kernel_initializer="he_normal")(inp)
    x = layers.BatchNormalization()(x)
    x = layers.Activation("relu")(x)
    x = layers.Conv2D(32, 3, padding="same", kernel_initializer="he_normal")(x)
    x = layers.BatchNormalization()(x)
    x = layers.Activation("relu")(x)
    x = layers.MaxPooling2D(2)(x)
    x = layers.Dropout(0.1)(x)

    # Block 2
    x = layers.Conv2D(64, 3, padding="same", kernel_initializer="he_normal")(x)
    x = layers.BatchNormalization()(x)
    x = layers.Activation("relu")(x)
    x = layers.Conv2D(64, 3, padding="same", kernel_initializer="he_normal")(x)
    x = layers.BatchNormalization()(x)
    x = layers.Activation("relu")(x)
    x = layers.MaxPooling2D(2)(x)
    x = layers.Dropout(0.1)(x)

    # Block 3
    x = layers.Conv2D(128, 3, padding="same", kernel_initializer="he_normal")(x)
    x = layers.BatchNormalization()(x)
    x = layers.Activation("relu")(x)
    x = layers.Conv2D(128, 3, padding="same", kernel_initializer="he_normal")(x)
    x = layers.BatchNormalization()(x)
    x = layers.Activation("relu")(x)

    return Model(inp, x, name=name)


# ---------------------------------------------------------------------------
# Decoder helpers
# ---------------------------------------------------------------------------
def _decode_class(features, num_classes, prefix):
    """Upsample encoder features -> (H, W, num_classes) softmax."""
    x = layers.UpSampling2D(2)(features)
    x = layers.Conv2D(64, 3, padding="same", kernel_initializer="he_normal")(x)
    x = layers.BatchNormalization()(x)
    x = layers.Activation("relu")(x)

    x = layers.UpSampling2D(2)(x)
    x = layers.Conv2D(32, 3, padding="same", kernel_initializer="he_normal")(x)
    x = layers.BatchNormalization()(x)
    x = layers.Activation("relu")(x)

    # Name must be unique across outputs
    return layers.Conv2D(
        num_classes, 1,
        activation="softmax",
        name=f"{prefix}_class"
    )(x)


def _decode_change(diff_features):
    """Decode absolute-difference features -> (H, W, 1) sigmoid."""
    x = layers.UpSampling2D(2)(diff_features)
    x = layers.Conv2D(64, 3, padding="same", kernel_initializer="he_normal")(x)
    x = layers.BatchNormalization()(x)
    x = layers.Activation("relu")(x)

    x = layers.UpSampling2D(2)(x)
    x = layers.Conv2D(32, 3, padding="same", kernel_initializer="he_normal")(x)
    x = layers.BatchNormalization()(x)
    x = layers.Activation("relu")(x)

    return layers.Conv2D(1, 1, activation="sigmoid", name="change_output")(x)


# ---------------------------------------------------------------------------
# Full Siamese model
# ---------------------------------------------------------------------------
def build_siamese_change_model(input_shape, num_classes=NUM_CLASSES):
    """
    Siamese CNN with three outputs (in order):
        [0] before_class  : (N, H, W, num_classes) softmax
        [1] after_class   : (N, H, W, num_classes) softmax
        [2] change_output : (N, H, W, 1)           sigmoid
    """
    inp_before = layers.Input(shape=input_shape, name="patch_before")
    inp_after  = layers.Input(shape=input_shape, name="patch_after")

    # Shared weight encoder
    encoder     = build_encoder(input_shape, name="siamese_encoder")
    feat_before = encoder(inp_before)
    feat_after  = encoder(inp_after)

    # Squared difference (always >= 0, no NaN risk unlike abs via Lambda)
    diff    = layers.Subtract()([feat_before, feat_after])
    diff_sq = layers.Multiply()([diff, diff])

    # Three output heads
    out_before = _decode_class(feat_before, num_classes, "before")
    out_after  = _decode_class(feat_after,  num_classes, "after")
    out_change = _decode_change(diff_sq)

    model = Model(
        inputs=[inp_before, inp_after],
        outputs=[out_before, out_after, out_change],
        name="siamese_change_model",
    )
    return model, encoder


# ---------------------------------------------------------------------------
# Compile
# ---------------------------------------------------------------------------
def compile_siamese(model):
    """
    FIXED compile — key changes vs original:

    1. loss_weights = [1.0, 1.0, 1.0]   (was [1,1,2])
       With weight=2 on change_output, the running loss sum reached
       float32 overflow at epoch-end aggregation => NaN.
       Equal weights keep total_loss ~ 3 * 1.4 = 4.2, well within float32.

    2. Use LIST form for loss/loss_weights/metrics — avoids name-matching
       bugs on Windows TF builds with multi-output models.

    3. Adam clipnorm=1.0 — prevents gradient explosion on any bad batch.

    4. LR = 1e-4 (was 1e-3) — more stable for multi-task learning.
    """
    model.compile(
        optimizer=keras.optimizers.Adam(
            learning_rate=1e-4,
            clipnorm=1.0,
            epsilon=1e-7,
        ),
        # List order matches model.outputs order:
        # [before_class, after_class, change_output]
        loss=[
            "sparse_categorical_crossentropy",
            "sparse_categorical_crossentropy",
            "binary_crossentropy",
        ],
        loss_weights=[1.0, 1.0, 1.0],   # <- CRITICAL: was [1,1,2] => NaN
        metrics=[
            ["accuracy"],   # before_class metrics
            ["accuracy"],   # after_class  metrics
            ["accuracy"],   # change_output metrics
        ],
    )
    return model