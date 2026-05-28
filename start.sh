#!/bin/bash

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}🎮 Minecraft Launcher - Quick Start${NC}\n"

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
    echo -e "${YELLOW}📦 Installing dependencies...${NC}"
    npm install
    echo ""
fi

# Function to check if port is in use
check_port() {
    if lsof -i :$1 >/dev/null 2>&1; then
        return 0  # Port in use
    else
        return 1  # Port available
    fi
}

# Check if backend is running
if check_port 3000; then
    echo -e "${GREEN}✓${NC} Backend server already running on port 3000"
else
    echo -e "${YELLOW}▶${NC} Starting backend server..."
    node server.js &
    SERVER_PID=$!
    sleep 2
    
    if check_port 3000; then
        echo -e "${GREEN}✓${NC} Backend server started on port 3000 (PID: $SERVER_PID)"
    else
        echo -e "${RED}✗${NC} Failed to start backend server"
        exit 1
    fi
fi

echo -e "${YELLOW}▶${NC} Starting Electron launcher..."
echo ""

npm start

# Kill backend if we started it
if [ ! -z "$SERVER_PID" ]; then
    kill $SERVER_PID 2>/dev/null
fi

echo ""
echo -e "${GREEN}👋 Goodbye!${NC}"
