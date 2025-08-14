// middleware/auth.js
const jwt = require('jsonwebtoken');

function protect(req, res, next) {
    const token = req.cookies?.token;
    if (!token) return res.redirect('/login'); // No token → must login

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded; // { id, email, name }
        next();
    } catch (err) {
        console.error(err);
        return res.redirect('/login');
    }
}

module.exports = { protect };
