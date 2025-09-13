// server2.js – simplified backend (no DB, in-memory storage)
// Install first: npm i express cors axios dotenv

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// ---------------------------
// In-memory storage
// ---------------------------
let bookings = [];
let testimonials = [];

// ---------------------------
// Helpers
// ---------------------------

/** Format date & time nicely for Telegram */
function formatDateAndTime(dateInput) {
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) {
    return { formattedDate: 'Invalid date', formattedTime: '' };
  }
  const pad = n => n.toString().padStart(2, '0');
  const year = d.getFullYear();
  const month = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  let hours = d.getHours();
  const minutes = pad(d.getMinutes());
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return {
    formattedDate: `${year}-${month}-${day}`,
    formattedTime: `${pad(hours)}:${minutes} ${ampm}`
  };
}

/** Send Telegram booking notification */
async function sendTelegramNotification(booking) {
  const { formattedDate, formattedTime } = formatDateAndTime(booking.datetime);
  const message = `
✅ *New Booking*

Customer's name: ${booking.name}
Phone: ${booking.phone}
Service: ${booking.service}
Duration: ${booking.duration}
Price: ${booking.price}
Date: *${formattedDate}*
Time: *${formattedTime}*

Remarks:
1. Aroma Oil: ${booking.aroma_oil || 'Not specified'}
2. Pressure: ${booking.pressure || 'Not specified'}
3. Body area to focus: ${booking.focus_area || 'None'}
4. Body area to avoid: ${booking.avoid_area || 'None'}

🔔 Please prepare the room.
`;

  try {
    await axios.post(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      chat_id: process.env.TELEGRAM_CHAT_ID,
      text: message,
      parse_mode: 'Markdown',
    });
    console.log('✅ Telegram booking alert sent');
  } catch (error) {
    console.error('❌ Failed to send Telegram booking alert:', error.message);
  }
}

/** Send Telegram cancellation notification */
async function sendTelegramCancelNotification(booking) {
  const { formattedDate, formattedTime } = formatDateAndTime(booking.datetime);
  const message = `
❌ *Booking Canceled*

Customer's name: ${booking.name}
Phone: ${booking.phone}
Service: ${booking.service}
Date: *${formattedDate}*
Time: *${formattedTime}*

⚠️ This booking has been canceled.
`;

  try {
    await axios.post(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      chat_id: process.env.TELEGRAM_CHAT_ID,
      text: message,
      parse_mode: 'Markdown',
    });
    console.log('✅ Telegram cancellation alert sent');
  } catch (error) {
    console.error('❌ Failed to send Telegram cancellation alert:', error.message);
  }
}

// ---------------------------
// Booking Endpoints
// ---------------------------

// Create a booking
app.post('/booking', async (req, res) => {
  const { service, duration, price, name, phone, datetime, aromaOil, pressure, focusArea, avoidArea } = req.body;

  if (!service || !duration || !price || !name || !phone || !datetime) {
    return res.status(400).json({ error: 'Missing required fields.' });
  }

  const booking = {
    id: Date.now(),
    service,
    duration,
    price,
    name,
    phone,
    datetime,
    aroma_oil: aromaOil,
    pressure,
    focus_area: focusArea,
    avoid_area: avoidArea,
    bookedOn: new Date().toISOString()
  };

  // send Telegram booking notification
  await sendTelegramNotification(booking);

  bookings.push(booking);
  res.status(201).json(booking);
});

// Get all bookings
app.get('/booking', (req, res) => {
  res.json(bookings);
});

// Delete a booking + notify Telegram
app.delete('/booking/:id', async (req, res) => {
  const { id } = req.params;
  const idx = bookings.findIndex(b => b.id === Number(id));
  if (idx === -1) {
    return res.status(404).json({ error: 'Booking not found.' });
  }

  const [removed] = bookings.splice(idx, 1);

  // send Telegram cancellation notification
  await sendTelegramCancelNotification(removed);

  res.json({ message: `Booking with ID ${id} cancelled and Telegram notified.` });
});

// ---------------------------
// Testimonial Endpoints
// ---------------------------

// Create testimonial (snake_case for frontend compatibility)
app.post('/api/testimonials', (req, res) => {
  const { reviewerName, reviewerEmail, reviewTitle, reviewText, rating, genuineOpinion } = req.body;

  if (!reviewerName || !reviewerEmail || !reviewText || !rating || genuineOpinion === undefined) {
    return res.status(400).json({ error: 'Reviewer name, email, review text, rating, and genuine opinion are required.' });
  }

  if (rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Rating must be between 1 and 5.' });
  }

  const testimonial = {
    id: Date.now(),
    reviewer_name: reviewerName,
    reviewer_email: reviewerEmail,
    review_title: reviewTitle && reviewTitle.trim() !== "" ? reviewTitle : "No Title",
    review_text: reviewText && reviewText.trim() !== "" ? reviewText : "N/A",
    rating,
    genuine_opinion: genuineOpinion,
    created_at: new Date().toISOString()
  };

  testimonials.push(testimonial);
  res.status(201).json(testimonial);
});

// Get all testimonials (newest first)
app.get('/api/testimonials', (req, res) => {
  const sorted = [...testimonials].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  res.json(sorted);
});

// Delete testimonial by ID
app.delete('/api/testimonials/:id', (req, res) => {
  const { id } = req.params;
  const idx = testimonials.findIndex(t => t.id === Number(id));

  if (idx === -1) {
    return res.status(404).json({ error: `Testimonial with ID ${id} not found.` });
  }

  testimonials.splice(idx, 1);
  res.json({ message: `✅ Testimonial with ID ${id} deleted successfully.` });
});


// ---------------------------
// Start Server
// ---------------------------
app.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
  console.log('Telegram alerts enabled – check your bot/chat.');
});
