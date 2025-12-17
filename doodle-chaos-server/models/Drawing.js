const mongoose = require('mongoose')

const DrawingSchema = new mongoose.Schema({
  playerId: String,
  word: String,
  image: String,
  votes: Number,
  createdAt: { type: Date, default: Date.now }
})

module.exports = mongoose.model('Drawing', DrawingSchema)
