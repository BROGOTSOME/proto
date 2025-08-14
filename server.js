// server.js
const express = require('express');
const app = express();
const port = 4000;
const cors = require('cors');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();
const cookieParser = require('cookie-parser');
const User = require('./models/user');
const { hashPassword, comparePassword } = require('./utils/bcrypt');
const { signToken } = require('./utils/jwt');
const { protect } = require('./middleware/auth');
const Picture = require('./models/picture');
mongoose.connect('mongodb://localhost:27017/payment')

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());
app.use(cookieParser());

// View engine
app.set('view engine', 'ejs');

// ------------------ ROUTES ------------------
// razorpay.js

const razorpay = require('./config/razorpay.config.js');    
//backend route for creating a Razorpay order
app.post('/create-order/:pictureId', protect, async (req, res) => {
  try {
    const pic = await Picture.findById(req.params.pictureId);
    if (!pic) return res.status(404).json({ error: 'Picture not found' });

    const order = await razorpay.orders.create({
      amount: pic.price * 100, // amount in paise
      currency: 'INR',
      receipt: `receipt_${Date.now()}`,
      notes: {
        userId: req.user.id,
        pictureId: req.params.pictureId
      }
    });

    res.json({
      id: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create order' });
  }
});
// Create Razorpay order
   
//orderverfication
const crypto = require('crypto');

app.post('/verify-payment', protect, async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, pictureId } = req.body;

    const body = razorpay_order_id + "|" + razorpay_payment_id;

    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(body.toString())
      .digest('hex');

    if (expectedSignature === razorpay_signature) {
      await User.updateOne(
        { _id: req.user.id, pic_own: { $ne: pictureId } },
        { $push: { pic_own: pictureId } }
      );
      return res.json({ success: true });
    }

    res.json({ success: false });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
});





// Home
app.get('/', (req, res) => {
  res.render('index', { title: 'Home', error: null, success: null, formData: {} });
});

// Login page
app.get('/login', (req, res) => {
  res.render('login', { title: 'Login', error: null, formData: {} });
});

// Register page
app.get('/register', (req, res) => {
  res.render('register', { title: 'Register', error: null, success: null, formData: {} });
});

// Register user
app.post('/register', async (req, res) => {
  const { name, email, password } = req.body;
  try {
    const exists = await User.findOne({ email: (email || '').toLowerCase().trim() });
    if (exists) {
      return res.render('register', {
        title: 'Register',
        error: 'Email already registered!',
        success: null,
        formData: { name, email }
      });
    }

    const hashed = await hashPassword(password || '');
    const user = await User.create({
      name: (name || '').trim(),
      email: (email || '').toLowerCase().trim(),
      password: hashed
    });

    const token = signToken({ id: user._id, email: user.email, name: user.name });

    res.cookie('token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    return res.redirect('/dashboard');
  } catch (err) {
    console.error(err);
    return res.render('register', {
      title: 'Register',
      error: 'Something went wrong, please try again.',
      success: null,
      formData: { name, email }
    });
  }
});

// Login user
app.post('/login', async (req, res) => {
  const { email, password } = req.body;

  try {
    const user = await User.findOne({ email });
    if (!user) {
      return res.render('login', {
        title: 'Login',
        error: 'Invalid email or password.',
        formData: { email }
      });
    }

    const isMatch = await comparePassword(password, user.password);
    if (!isMatch) {
      return res.render('login', {
        title: 'Login',
        error: 'Invalid email or password.',
        formData: { email }
      });
    }

    const token = signToken({ id: user._id, email: user.email, name: user.name });

    res.cookie('token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    return res.redirect('/dashboard');
  } catch (err) {
    console.error(err);
    return res.render('login', {
      title: 'Login',
      error: 'Something went wrong. Please try again.',
      formData: { email }
    });
  }
});

// Dashboard
app.get('/dashboard', protect, async (req, res) => {
  try {
    // Load the current user with owned pictures
    // Note: req.user is set by protect middleware from the token payload
    const user = await User.findById(req.user.id).populate('pic_own').lean();

    // Load all pictures for the "Buy" section
    const allPictures = await Picture.find({}).lean();

    return res.render('dashboard', {
      title: 'Dashboard',
      user,            // includes user.name and user.pic_own populated
      allPictures,     // full catalog
      success: null,
      error: null
    });
  } catch (err) {
    console.error(err);
    return res.status(500).render('dashboard', {
      title: 'Dashboard',
      user: null,
      allPictures: [],
      success: null,
      error: 'Failed to load dashboard.'
    });
  }
});
// ✅ Admin route
app.get('/admin', protect, (req, res) => {
  console.log('Decoded user in /admin:', req.user); // debug

  if (req.user.email.toLowerCase() === 'admin@gmail.com') {
    return res.render('admin', { title: 'Admin Panel', user: req.user });
  } else {
    return res.status(403).send('<h1>403 Forbidden</h1><p>You are not an admin.</p>');
  }
});
  // Adjust path
app.post('/admin', async (req, res) => {
    const { title, description, imageUrl, price } = req.body;

    try {
        await Picture.create({
            title,
            description,
            imageUrl,
            price
        });

        return res.render('admin', {
            title: 'Admin Panel',
            success: 'Picture added successfully!',
            error: null
        });

    } catch (err) {
        console.error(err);
        return res.render('admin', {
            title: 'Admin Panel',
            error: 'Something went wrong. Please try again.',
            success: null
        });
    }
});
app.post('/buy/:pictureId', protect, async (req, res) => {
  const { pictureId } = req.params;

  try {
    // Ensure the picture exists
    const pic = await Picture.findById(pictureId);
    if (!pic) {
      return res.status(404).render('dashboard', {
        title: 'Dashboard',
        user: await User.findById(req.user.id).populate('pic_own').lean(),
        allPictures: await Picture.find({}).lean(),
        error: 'Picture not found.',
        success: null
      });
    }

    // Add to user's owned pictures if not already owned
    await User.updateOne(
      { _id: req.user.id, pic_own: { $ne: pictureId } },
      { $push: { pic_own: pictureId } }
    );

    return res.redirect('/dashboard');
  } catch (err) {
    console.error(err);
    // Fallback: reload dashboard with error
    try {
      const user = await User.findById(req.user.id).populate('pic_own').lean();
      const allPictures = await Picture.find({}).lean();
      return res.status(500).render('dashboard', {
        title: 'Dashboard',
        user,
        allPictures,
        error: 'Failed to complete purchase. Please try again.',
        success: null
      });
    } catch {
      return res.status(500).send('Failed to complete purchase.');
    }
  }
});
// server.js (snippet)






// --------------------------------------------

app.listen(port, () => {
  console.log(`Server is running on http://localhost:${port}`);
});
