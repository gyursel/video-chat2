const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, "public")));

const rooms = {}; // roomId -> [socketId1, socketId2]
const socketToRoom = new Map();

function removeSocketFromRoom(socketId) {
  const roomId = socketToRoom.get(socketId);
  if (!roomId) return;

  if (rooms[roomId]) {
    rooms[roomId] = rooms[roomId].filter((id) => id !== socketId);

    const remaining = rooms[roomId];
    if (remaining.length > 0) {
      io.to(remaining[0]).emit("partner-disconnected");
    }

    if (rooms[roomId].length === 0) {
      delete rooms[roomId];
    }
  }

  socketToRoom.delete(socketId);
}

io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  socket.on("create-room", (roomId) => {
    removeSocketFromRoom(socket.id);

    rooms[roomId] = [socket.id];
    socketToRoom.set(socket.id, roomId);
    socket.join(roomId);

    socket.emit("room-created", roomId);
    socket.emit("waiting");
  });

  socket.on("join-room", (roomId) => {
    removeSocketFromRoom(socket.id);

    if (!rooms[roomId]) {
      socket.emit("error-msg", "Room not found");
      return;
    }

    if (rooms[roomId].length >= 2) {
      socket.emit("error-msg", "Room is full");
      return;
    }

    rooms[roomId].push(socket.id);
    socketToRoom.set(socket.id, roomId);
    socket.join(roomId);

    const users = rooms[roomId];

    if (users.length === 2) {
      io.to(users[0]).emit("matched", { initiator: true });
      io.to(users[1]).emit("matched", { initiator: false });
    }
  });

  socket.on("signal", ({ roomId, data }) => {
    socket.to(roomId).emit("signal", data);
  });

  socket.on("chat-message", ({ roomId, text }) => {
    socket.to(roomId).emit("chat-message", text);
  });

  socket.on("leave-room", () => {
    removeSocketFromRoom(socket.id);
  });

  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
    removeSocketFromRoom(socket.id);
  });
});

server.listen(3000, () => {
  console.log("Server running on http://localhost:3000");
});