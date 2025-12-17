const express = require('express')
const http = require('http')
const cors = require('cors')
const mongoose = require('mongoose')
const { Server } = require('socket.io')
const Drawing = require('./models/Drawing.js')

mongoose.connect('mongodb://127.0.0.1:27017/drawgame')

const app = express()
app.use(cors())
app.use(express.json())

const server = http.createServer(app)
const io = new Server(server, {
  cors: { origin: 'http://localhost:5173' }
})

const rooms = {}
const words = ['Кот', 'Панда', 'Кекс', 'Единорог', 'Чай']

// 📸 API — галерея
app.get('/gallery', async (req, res) => {
  const drawings = await Drawing.find().sort({ createdAt: -1 })
  res.json(drawings)
})

function startGame(roomId) {
  const room = rooms[roomId]
  if (!room || room.started) return

  room.started = true
  room.word = words[Math.floor(Math.random() * words.length)]
  room.time = 40
  room.votes = {}
  room.canvases = {}

  io.to(roomId).emit('game-started', {
    word: room.word,
    time: room.time
  })

  room.timer = setInterval(() => {
    room.time--
    io.to(roomId).emit('timer', room.time)

    if (room.time <= 0) {
      clearInterval(room.timer)
      io.to(roomId).emit('game-ended')
      startVoting(roomId)
    }
  }, 1000)
}

function startVoting(roomId) {
  const room = rooms[roomId]
  if (!room) return

  io.to(roomId).emit('start-voting')

  setTimeout(() => finishVoting(roomId), 15000)
}

async function finishVoting(roomId) {
  const room = rooms[roomId]
  if (!room) return

  let winner = null
  let max = -1

  for (const id in room.votes) {
    if (room.votes[id] > max) {
      max = room.votes[id]
      winner = id
    }
  }

  if (winner && room.canvases[winner]) {
    await Drawing.create({
      playerId: winner,
      word: room.word,
      image: room.canvases[winner],
      votes: max
    })
  }

  io.to(roomId).emit('winner', {
    playerId: winner,
    votes: max
  })
}

io.on('connection', socket => {
  socket.on('create-room', () => {
    const id = Math.random().toString(36).slice(2, 7)
    rooms[id] = { users: [socket.id], started: false }
    socket.join(id)
    socket.emit('room-created', id)
    io.to(id).emit('room-update', rooms[id].users)
  })

  socket.on('join-room', id => {
    const room = rooms[id]
    if (!room || room.users.length >= 4) return
    room.users.push(socket.id)
    socket.join(id)
    io.to(id).emit('room-update', room.users)
    if (room.users.length >= 3) startGame(id)
  })

  socket.on('draw', data => {
    socket.to(data.roomId).emit('draw', data)
  })

  socket.on('canvas-data', ({ roomId, image }) => {
    rooms[roomId].canvases[socket.id] = image
  })

  socket.on('vote', ({ roomId, targetId }) => {
    rooms[roomId].votes[targetId] =
      (rooms[roomId].votes[targetId] || 0) + 1
  })
})

server.listen(3000, () =>
  console.log('🚀 Server running on http://localhost:3000')
)
