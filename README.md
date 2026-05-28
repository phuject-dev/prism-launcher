# Minecraft Launcher - Complete Setup Guide

## Project Structure

```
minecraft-launcher/
├── package.json                 # Dependencies & scripts
├── server.js                    # Backend server (mods & manifests)
├── src/
│   ├── main.js                 # Electron main process
│   ├── preload.js              # Secure IPC bridge
│   ├── renderer.js             # UI logic & state management
│   ├── index.html              # Main UI
│   └── styles.css              # All styling
└── README.md                    # This file
```

## Installation

### 1. Install Dependencies

```bash
cd minecraft-launcher
npm install
```

This installs:
- `electron` - Desktop app framework
- `axios` - HTTP client for downloads
- `express` - Backend server
- `cors` - Cross-origin requests

### 2. Start the Backend Server

In one terminal:

```bash
npm run server
# or
node server.js
```

You should see:
```
🚀 Minecraft Launcher Server running on http://localhost:3000
📦 Available Servers:
   🌍 Survival Plus - online
   ⚡ Tech World (Coming Soon) - coming_soon
```

### 3. Start the Launcher (in another terminal)

```bash
npm start
# or
electron .
```

Or with debug tools:
```bash
npm run dev
```

## Features

✨ **What's Implemented:**

### Launcher
- ✅ Beautiful modern UI with dark theme
- ✅ Server selection sidebar
- ✅ Server details with stats
- ✅ Mod installation with progress tracking
- ✅ Double progress bars (global + per-file)
- ✅ Mod list with status indicators
- ✅ Launch Minecraft button
- ✅ Error & success modals
- ✅ Hash verification for mod integrity
- ✅ Installed mods detection

### Backend
- ✅ Serve server manifests
- ✅ Serve mod files with progress
- ✅ Server list API
- ✅ Health check endpoint
- ✅ Support for multiple modpacks

### IPC Communication
- ✅ Secure preload bridge
- ✅ Non-blocking file operations
- ✅ Real-time progress events
- ✅ Error handling

## How It Works

### 1. Startup Flow
```
Launcher Starts
    ↓
Load Servers from Backend
    ↓
User Selects Server
    ↓
Fetch Server Manifest
    ↓
Check Installed Mods
    ↓
Update UI with Status
```

### 2. Installation Flow
```
User Clicks "Install Mods"
    ↓
Main Process Gets Manifest
    ↓
For Each Mod:
    ├─ Check if Already Installed & Valid
    ├─ Download If Missing/Invalid
    ├─ Verify SHA256 Hash
    ├─ Send Progress to UI
    └─ Update Mod List
    ↓
Installation Complete
    ↓
Enable "Launch" Button
```

### 3. File Structure (User's Computer)

The launcher creates:
```
~/AppData/minecraft-launcher/          (Windows)
~/.config/minecraft-launcher/          (Linux)
~/Library/Application Support/minecraft-launcher/  (macOS)
├── mods/
│   ├── fabric-api-0.92.0.jar
│   ├── sodium-0.5.3.jar
│   └── ... (40+ more mods)
├── libraries/
├── assets/
└── versions/
```

## Configuration

### Change Mods Server URL

Edit `src/main.js`:
```javascript
const MODS_SERVER = 'https://your-server.com'; // Change this
```

### Add New Server

Edit `server.js`:
```javascript
const servers = [
  // ... existing servers
  {
    id: 'your-server',
    name: 'Your Server Name',
    icon: '🎮',
    description: 'Your description',
    status: 'online'
  }
];

const modpacks = {
  'your-server': {
    id: 'your-server',
    name: 'Your Server Name',
    // ... rest of config
    mods: [
      // Add mods here
    ]
  }
};
```

### Add Mods to a Server

In `server.js`, add to the mods array:
```javascript
{
  name: 'Mod Name',
  filename: 'mod-file.jar',
  sha256: 'hash_of_file', // Calculate with: sha256sum file.jar
  size: 1524000 // in bytes
}
```

## API Endpoints

All requests go to `http://localhost:3000` (configurable):

### Get Servers
```
GET /api/servers

Response:
[
  {
    "id": "survival",
    "name": "Survival Plus",
    "icon": "🌍",
    "description": "Vanilla Enhanced...",
    "status": "online"
  },
  ...
]
```

### Get Manifest
```
GET /api/manifest/survival

Response:
{
  "id": "survival",
  "name": "Survival Plus",
  "icon": "🌍",
  "mcVersion": "1.20.1",
  "modLoader": "fabric",
  "javaargs": "-Xmx4G -Xms2G...",
  "totalSize": 1258291200,
  "mods": [
    {
      "name": "Fabric API",
      "filename": "fabric-api-0.92.0.jar",
      "sha256": "a1b2c3...",
      "size": 1524000
    },
    ...
  ]
}
```

### Download Mod
```
GET /mods/survival/fabric-api-0.92.0.jar

Returns: Binary file stream
```

## Development

### Debug Mode
```bash
npm run dev
# Opens DevTools automatically
```

### File Locations
- **Launcher Code**: `src/`
- **Backend Code**: `server.js`
- **User Data**: `~/.config/minecraft-launcher/` (Linux/Mac) or `%APPDATA%/minecraft-launcher/` (Windows)

### Building for Distribution

```bash
npm run build
```

Creates executable for:
- Windows (`.exe`)
- macOS (`.dmg`)
- Linux (`.AppImage`)

## Troubleshooting

### Backend not connecting
- Make sure `server.js` is running on `localhost:3000`
- Check firewall settings
- Try `curl http://localhost:3000/health`

### Mods not downloading
- Verify backend is running
- Check network connection
- Ensure `MODS_SERVER` URL is correct

### Minecraft won't launch
- Verify Java is installed
- Check Java path in `src/main.js`
- Ensure mods folder exists

### Installation stuck
- Check free disk space
- Try deleting problematic mod and restarting
- Check backend logs

## Performance Tips

1. **Download Speed**: Use CDN like Cloudflare or AWS CloudFront
2. **Mod Size**: Compress mods before hosting (gzip)
3. **Caching**: Implement mod caching with ETags
4. **Parallel Downloads**: Download multiple mods concurrently
5. **Resume Support**: Implement HTTP range requests

## Security

- ✅ SHA256 hash verification
- ✅ Isolated context with preload script
- ✅ No hardcoded credentials
- ✅ CORS enabled (configure for production)
- ✅ Input validation on IPC calls

## Next Steps

1. **Real Mod Files**: Replace dummy mod files with real ones
2. **Tech World Server**: Complete the second modpack
3. **Update System**: Add automatic launcher updates
4. **Account System**: Integrate with Minecraft accounts
5. **Cloud Saves**: Sync world saves
6. **Discord Integration**: Show launcher in Discord status
7. **Shader Support**: Custom shader selection
8. **Version Management**: Support multiple MC versions

## License

MIT - Feel free to use and modify!

---

**Happy Modding! ⛏️**
