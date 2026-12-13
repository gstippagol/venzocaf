let ioInstance = null;

const initSocket = (server) => {
  const { Server } = require('socket.io');
  ioInstance = new Server(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST', 'PUT', 'DELETE'],
    },
  });

  ioInstance.on('connection', (socket) => {
    // Join room based on role or interest
    socket.on('joinRoom', (room) => {
      socket.join(room);
    });

    socket.on('leaveRoom', (room) => {
      socket.leave(room);
    });

    socket.on('disconnect', () => {
    });
  });

  return ioInstance;
};

const getIO = () => {
  return ioInstance;
};

// Helper notification dispatcher
const emitEvent = (eventName, data, room = null) => {
  if (!ioInstance) return;
  if (room) {
    ioInstance.to(room).emit(eventName, data);
  } else {
    ioInstance.emit(eventName, data);
  }
};

module.exports = {
  initSocket,
  getIO,
  emitEvent,
};
