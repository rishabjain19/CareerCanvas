const jwt = require('jsonwebtoken');
const User = require('../models/User');

const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  // expects header format: "Bearer <token>"
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Not authorized, no token provided' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.purpose && decoded.purpose !== 'auth') {
      return res.status(401).json({ message: 'Not authorized, invalid token type' });
    }

    const user = await User.findById(decoded.userId).select('_id passwordChangedAt');
    if (!user) {
      return res.status(401).json({ message: 'Not authorized, user no longer exists' });
    }

    // Invalidate tokens issued before the last password reset/change
    if (user.passwordChangedAt) {
      const changedAtSeconds = Math.floor(user.passwordChangedAt.getTime() / 1000);
      if (decoded.iat < changedAtSeconds) {
        return res.status(401).json({
          message: 'Session expired after password change. Please log in again.',
          code: 'TOKEN_INVALIDATED',
        });
      }
    }

    // attach userId to the request so controllers know who's making the request
    req.userId = user._id.toString();
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        message: 'Session expired. Please log in again.',
        code: 'TOKEN_EXPIRED',
      });
    }
    return res.status(401).json({ message: 'Not authorized, token failed' });
  }
};

module.exports = protect;
