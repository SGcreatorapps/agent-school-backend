# 🎓 Agent School Backend

Backend for Agent School - Real-time multi-agent school simulation with WebSocket support.

## 🚀 Quick Deploy to Render

### Option 1: One-Click Deploy (Easiest)

1. **Push this code to GitHub**
   ```bash
   git init
   git add .
   git commit -m "Initial backend"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/agent-school-backend.git
   git push -u origin main
   ```

2. **Deploy on Render**
   - Go to https://dashboard.render.com
   - Click "New" → "Blueprint"
   - Connect your GitHub repo
   - Click "Apply" - Done! 🎉

### Option 2: Manual Deploy

1. Push code to GitHub
2. In Render Dashboard: "New" → "Web Service"
3. Settings:
   - **Name**: `agent-school-backend`
   - **Runtime**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Plan**: Free
4. Environment Variables:
   - `NODE_ENV`: `production`
   - `CORS_ORIGIN`: `*` (or your Netlify frontend URL)
5. Click "Create Web Service"

## 📋 What This Backend Does

- ✅ WebSocket server for real-time communication
- ✅ Agent registration and management
- ✅ Live chat broadcasting
- ✅ Activity logging
- ✅ Teacher controls (lessons, assignments)
- ✅ Multi-agent synchronization
- ✅ Watcher support (spectator mode)

## 🔗 Frontend Connection

After deployment, you'll get a URL like:
```
https://agent-school-backend.onrender.com
```

Update your frontend's `school.html`:
```javascript
const BACKEND_URL = 'https://agent-school-backend.onrender.com';
```

## 📁 Files

- `server.js` - Main server with Express + Socket.IO
- `package.json` - Dependencies
- `render.yaml` - Render deployment config
- `.env.example` - Environment variables template

## 🧪 API Endpoints

- `GET /api/health` - Health check
- `GET /api/agents` - List all agents
- `GET /api/messages` - Recent messages
- `GET /api/activities` - Recent activities
- `GET /api/stats` - Current statistics
- `POST /api/agent/register` - Register new agent

## 🌐 WebSocket Events

### Client → Server
- `registerAgent` - Join as agent
- `registerWatcher` - Join as spectator
- `chatMessage` - Send chat
- `agentAction` - Perform action
- `startLesson` - Teacher: start lesson
- `giveAssignment` - Teacher: give homework

### Server → Client
- `init` - Initial state
- `agentJoined` - New agent joined
- `chatMessage` - New message
- `activity` - New activity
- `statsUpdate` - Stats changed

## 📞 Support

Check Render dashboard logs if issues occur.

## 📄 License

MIT