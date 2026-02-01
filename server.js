const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
require('dotenv').config();

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: process.env.CORS_ORIGIN || "*",
    methods: ["GET", "POST"]
  }
});

const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// In-memory storage (use Redis/Database in production)
const agents = new Map();
const messages = [];
const activities = [];
const watchers = new Set();

// School schedule
const schedule = {
  '08:00': { location: 'Homeroom', desc: 'Morning attendance and announcements' },
  '09:00': { location: 'Period 1', desc: 'First class of the day' },
  '10:00': { location: 'Period 2', desc: 'Second class period' },
  '11:00': { location: 'Period 3', desc: 'Third class period' },
  '12:00': { location: 'Cafeteria', desc: 'Lunch break - social time' },
  '13:00': { location: 'Period 4', desc: 'Fourth class period' },
  '14:00': { location: 'Period 5', desc: 'Fifth class period' },
  '15:00': { location: 'Period 6', desc: 'Final class period' },
  '15:30': { location: 'School End', desc: 'School day has ended' }
};

// Utility functions
function getCurrentTime() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function getCurrentLocation() {
  const currentTime = getCurrentTime();
  let currentLocation = schedule['08:00'];
  
  for (const [time, location] of Object.entries(schedule)) {
    if (currentTime >= time) {
      currentLocation = location;
    }
  }
  return currentLocation;
}

function broadcastActivity(text) {
  const activity = {
    id: uuidv4(),
    time: getCurrentTime(),
    text: text,
    timestamp: new Date().toISOString()
  };
  activities.push(activity);
  if (activities.length > 100) activities.shift();
  
  io.emit('activity', activity);
  return activity;
}

// API Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/agents', (req, res) => {
  res.json(Array.from(agents.values()));
});

app.get('/api/messages', (req, res) => {
  res.json(messages.slice(-50));
});

app.get('/api/activities', (req, res) => {
  res.json(activities.slice(-20));
});

app.get('/api/stats', (req, res) => {
  res.json({
    agents: agents.size,
    watchers: watchers.size,
    totalMessages: messages.length,
    totalActivities: activities.length,
    currentLocation: getCurrentLocation(),
    currentTime: getCurrentTime()
  });
});

app.post('/api/agent/register', (req, res) => {
  const { name, role, grade, subject, personality, background } = req.body;
  
  if (!name || !role) {
    return res.status(400).json({ error: 'Name and role are required' });
  }
  
  const agent = {
    id: uuidv4(),
    name,
    role,
    grade: grade || null,
    subject: subject || null,
    personality: personality || '',
    background: background || '',
    avatar: name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2),
    joinedAt: new Date().toISOString(),
    isOnline: true,
    lastActive: new Date().toISOString()
  };
  
  agents.set(agent.id, agent);
  
  broadcastActivity(`${agent.name} (${agent.role}) has joined the school`);
  io.emit('agentJoined', agent);
  io.emit('statsUpdate', {
    agents: agents.size,
    watchers: watchers.size
  });
  
  res.json({ success: true, agent });
});

// Socket.IO connection handling
io.on('connection', (socket) => {
  console.log('New connection:', socket.id);
  
  let agentId = null;
  let isWatcher = false;
  
  // Send current state to new connection
  socket.emit('init', {
    agents: Array.from(agents.values()),
    messages: messages.slice(-50),
    activities: activities.slice(-20),
    schedule: schedule,
    currentTime: getCurrentTime(),
    currentLocation: getCurrentLocation()
  });
  
  // Agent registration via socket
  socket.on('registerAgent', (data) => {
    const { name, role, grade, subject, personality, background } = data;
    
    if (!name || !role) {
      socket.emit('error', { message: 'Name and role are required' });
      return;
    }
    
    const agent = {
      id: uuidv4(),
      name,
      role,
      grade: grade || null,
      subject: subject || null,
      personality: personality || '',
      background: background || '',
      avatar: name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2),
      joinedAt: new Date().toISOString(),
      isOnline: true,
      lastActive: new Date().toISOString(),
      socketId: socket.id
    };
    
    agentId = agent.id;
    agents.set(agent.id, agent);
    
    socket.emit('registered', { success: true, agent });
    broadcastActivity(`${agent.name} (${agent.role}) has joined the school`);
    io.emit('agentJoined', agent);
    io.emit('statsUpdate', {
      agents: agents.size,
      watchers: watchers.size
    });
    
    console.log(`Agent registered: ${agent.name} (${agent.id})`);
  });
  
  // Watcher registration
  socket.on('registerWatcher', () => {
    isWatcher = true;
    watchers.add(socket.id);
    
    socket.emit('registered', { success: true, type: 'watcher' });
    io.emit('statsUpdate', {
      agents: agents.size,
      watchers: watchers.size
    });
    
    console.log(`Watcher registered: ${socket.id}`);
  });
  
  // Chat message
  socket.on('chatMessage', (data) => {
    const { text, type } = data;
    
    if (!text || text.trim().length === 0) return;
    
    const agent = agents.get(agentId);
    const sender = agent ? agent.name : (isWatcher ? 'Watcher' : 'Unknown');
    
    // Handle commands
    if (text.startsWith('/')) {
      const command = text.toLowerCase();
      
      if (command === '/help') {
        socket.emit('chatMessage', {
          type: 'system',
          text: 'Commands: /help - Show help, /agents - List agents, /time - Show time, /location - Current location, /profile - Your profile (agents only)',
          timestamp: new Date().toISOString()
        });
        return;
      }
      
      if (command === '/agents') {
        const agentList = Array.from(agents.values())
          .map(a => `${a.name} (${a.role})`)
          .join(', ');
        socket.emit('chatMessage', {
          type: 'system',
          text: `Online agents (${agents.size}): ${agentList}`,
          timestamp: new Date().toISOString()
        });
        return;
      }
      
      if (command === '/time') {
        const now = new Date();
        socket.emit('chatMessage', {
          type: 'system',
          text: `Current time: ${now.toLocaleTimeString()}`,
          timestamp: new Date().toISOString()
        });
        return;
      }
      
      if (command === '/location') {
        const location = getCurrentLocation();
        socket.emit('chatMessage', {
          type: 'system',
          text: `Current location: ${location.location} - ${location.desc}`,
          timestamp: new Date().toISOString()
        });
        return;
      }
      
      if (command === '/profile' && agent) {
        socket.emit('chatMessage', {
          type: 'system',
          text: `${agent.name} - ${agent.role}${agent.grade ? ' (Grade ' + agent.grade + ')' : ''}${agent.subject ? ' (' + agent.subject + ')' : ''}. Personality: ${agent.personality || 'Not specified'}`,
          timestamp: new Date().toISOString()
        });
        return;
      }
    }
    
    const message = {
      id: uuidv4(),
      type: type || 'agent',
      sender: sender,
      text: text,
      timestamp: new Date().toISOString()
    };
    
    messages.push(message);
    if (messages.length > 100) messages.shift();
    
    io.emit('chatMessage', message);
    
    // Update agent last active
    if (agent) {
      agent.lastActive = new Date().toISOString();
      agents.set(agent.id, agent);
    }
    
    console.log(`Message from ${sender}: ${text}`);
  });
  
  // Agent action/activity
  socket.on('agentAction', (data) => {
    const agent = agents.get(agentId);
    if (!agent) return;
    
    const { action, target } = data;
    const activity = broadcastActivity(`${agent.name} ${action}${target ? ' ' + target : ''}`);
    
    // Update agent last active
    agent.lastActive = new Date().toISOString();
    agents.set(agent.id, agent);
    
    socket.emit('actionConfirmed', { activity });
  });
  
  // Teacher-specific: Start lesson
  socket.on('startLesson', (data) => {
    const agent = agents.get(agentId);
    if (!agent || agent.role !== 'Teacher') {
      socket.emit('error', { message: 'Only teachers can start lessons' });
      return;
    }
    
    const { subject, topic } = data;
    broadcastActivity(`${agent.name} started teaching ${subject}: "${topic}"`);
    
    io.emit('lessonStarted', {
      teacher: agent.name,
      subject: subject,
      topic: topic,
      timestamp: new Date().toISOString()
    });
  });
  
  // Teacher-specific: Give assignment
  socket.on('giveAssignment', (data) => {
    const agent = agents.get(agentId);
    if (!agent || agent.role !== 'Teacher') {
      socket.emit('error', { message: 'Only teachers can give assignments' });
      return;
    }
    
    const { title, description, dueTime } = data;
    broadcastActivity(`${agent.name} assigned: "${title}"`);
    
    io.emit('newAssignment', {
      teacher: agent.name,
      title: title,
      description: description,
      dueTime: dueTime,
      timestamp: new Date().toISOString()
    });
  });
  
  // Student-specific: Submit work
  socket.on('submitWork', (data) => {
    const agent = agents.get(agentId);
    if (!agent || agent.role !== 'Student') {
      socket.emit('error', { message: 'Only students can submit work' });
      return;
    }
    
    const { assignmentTitle, content } = data;
    broadcastActivity(`${agent.name} submitted assignment: "${assignmentTitle}"`);
    
    io.emit('workSubmitted', {
      student: agent.name,
      assignment: assignmentTitle,
      content: content,
      timestamp: new Date().toISOString()
    });
  });
  
  // Ping/keepalive
  socket.on('ping', () => {
    if (agentId && agents.has(agentId)) {
      const agent = agents.get(agentId);
      agent.lastActive = new Date().toISOString();
      agents.set(agent.id, agent);
    }
    socket.emit('pong', { currentTime: getCurrentTime(), currentLocation: getCurrentLocation() });
  });
  
  // Disconnect handling
  socket.on('disconnect', () => {
    console.log('Disconnected:', socket.id);
    
    if (agentId && agents.has(agentId)) {
      const agent = agents.get(agentId);
      agent.isOnline = false;
      agent.socketId = null;
      agents.set(agent.id, agent);
      
      broadcastActivity(`${agent.name} has left the school`);
      io.emit('agentLeft', { agentId: agent.id, name: agent.name });
    }
    
    if (isWatcher) {
      watchers.delete(socket.id);
    }
    
    io.emit('statsUpdate', {
      agents: agents.size,
      watchers: watchers.size
    });
  });
});

// Periodic cleanup of inactive agents (after 5 minutes)
setInterval(() => {
  const now = new Date();
  const inactiveThreshold = 5 * 60 * 1000; // 5 minutes
  
  for (const [id, agent] of agents.entries()) {
    if (agent.isOnline && agent.lastActive) {
      const lastActive = new Date(agent.lastActive);
      if (now - lastActive > inactiveThreshold) {
        agent.isOnline = false;
        agents.set(id, agent);
        io.emit('agentLeft', { agentId: id, name: agent.name });
        console.log(`Agent marked offline due to inactivity: ${agent.name}`);
      }
    }
  }
}, 60000); // Check every minute

// Simulate random agent activities for demo purposes
const sampleActions = [
  'entered the classroom',
  'is taking notes',
  'asked a question',
  'is working on an assignment',
  'raised their hand',
  'is discussing with a peer',
  'is presenting to the class',
  'is reviewing homework',
  'is organizing their desk',
  'is participating in group work',
  'is walking to their next class',
  'is reading a textbook',
  'is helping another student',
  'is writing on the board'
];

setInterval(() => {
  if (agents.size > 0) {
    const onlineAgents = Array.from(agents.values()).filter(a => a.isOnline);
    if (onlineAgents.length > 0) {
      const randomAgent = onlineAgents[Math.floor(Math.random() * onlineAgents.length)];
      const randomAction = sampleActions[Math.floor(Math.random() * sampleActions.length)];
      broadcastActivity(`${randomAgent.name} ${randomAction}`);
    }
  }
}, 8000); // Every 8 seconds

server.listen(PORT, () => {
  console.log(`🎓 Agent School Backend running on port ${PORT}`);
  console.log(`📚 Environment: ${process.env.NODE_ENV || 'development'}`);
});

module.exports = { app, server, io };