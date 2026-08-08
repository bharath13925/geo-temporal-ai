# JWT Authentication Flow (Firebase + Node.js + MongoDB)

## 1. User Signup

User enters:

- Name
- Email
- Password

Frontend uses Firebase Authentication:

```js
createUserWithEmailAndPassword();
```

Firebase creates user and returns:

```json
{
  "uid": "firebase_uid",
  "email": "user@gmail.com"
}
```

Frontend sends user data to backend:

```http
POST /api/auth/signup
```

```json
{
  "uid": "firebase_uid",
  "name": "Bharath",
  "email": "user@gmail.com"
}
```

Backend stores user in MongoDB.

---

## 2. User Login

Frontend authenticates user using Firebase:

```js
signInWithEmailAndPassword();
```

Firebase returns:

```json
{
  "uid": "firebase_uid"
}
```

Frontend sends:

```http
POST /api/auth/login
```

```json
{
  "uid": "firebase_uid"
}
```

Backend finds user in MongoDB.

---

## 3. JWT Generation

Backend uses:

```env
JWT_SECRET=GeoTemporal_AI_JWT_2026_Secure_Key
```

Generate token:

```js
const token = jwt.sign(
  {
    uid: user.uid,
    email: user.email,
    role: "user",
  },
  process.env.JWT_SECRET,
  {
    expiresIn: "12h",
  },
);
```

JWT automatically creates:

```text
HEADER.PAYLOAD.SIGNATURE
```

Header:

```json
{
  "alg": "HS256",
  "typ": "JWT"
}
```

Payload:

```json
{
  "uid": "firebase_uid",
  "email": "user@gmail.com",
  "role": "user",
  "iat": 1750000000,
  "exp": 1750043200
}
```

Signature:

Generated using:

```text
Header + Payload + JWT_SECRET
```

Final JWT:

```text
eyJhbGciOiJIUzI1NiIs...
```

---

## 4. Store Token

Backend sends:

```json
{
  "token": "JWT_TOKEN"
}
```

Frontend stores:

```js
localStorage.setItem("geotemporal_token", token);
```

Important:

```text
Key   = geotemporal_token
Value = JWT Token
```

NOT:

```text
Value = JWT_SECRET
```

JWT_SECRET never leaves the backend.

---

## 5. Access Protected Routes

Frontend retrieves token:

```js
const token = localStorage.getItem("geotemporal_token");
```

Send API request:

```http
Authorization: Bearer JWT_TOKEN
```

Example:

```js
axios.get("/api/profile", {
  headers: {
    Authorization: `Bearer ${token}`,
  },
});
```

---

## 6. Frontend Token Check

Frontend cannot verify signature.

Frontend only:

```js
jwtDecode(token);
```

Checks:

```js
decoded.exp;
```

If:

```js
decoded.exp < currentTime;
```

Then:

```js
localStorage.removeItem("geotemporal_token");
```

Redirect:

```text
/login
```

---

## 7. Backend Verification

Middleware:

```js
jwt.verify(token, process.env.JWT_SECRET);
```

Backend extracts:

- Header
- Payload
- Signature

Recreates signature using:

```text
Header + Payload + JWT_SECRET
```

Compares:

```text
Generated Signature
=
Token Signature
```

If equal:

```js
next();
```

Request allowed.

Otherwise:

```js
401 Unauthorized
```

---

## 8. Why JWT_SECRET Is Safe

Backend:

```env
JWT_SECRET=mySecret123
```

Only backend knows this.

Frontend only receives:

```text
JWT_TOKEN
```

Never:

```text
JWT_SECRET
```

Therefore users cannot generate fake tokens.

---

## 9. Token Expiry

Generated with:

```js
expiresIn: "12h";
```

After 12 hours:

```js
jwt.verify();
```

fails.

User must login again.

---

## Complete Flow

```text
User Signup
      ↓
Firebase Creates User
      ↓
MongoDB Stores User
      ↓
User Login
      ↓
Firebase Auth Success
      ↓
Backend Generates JWT
      ↓
Frontend Stores JWT
      ↓
localStorage
      ↓
Protected API Request
      ↓
Authorization: Bearer TOKEN
      ↓
Backend jwt.verify()
      ↓
Valid → Allow Access
Invalid/Expired → Reject Access
```
