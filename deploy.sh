#!/bin/bash
set -e

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${GREEN}🚀 Telegram URL Uploader Bot - VPS Deployment Script${NC}"

# Check if running as root
if [ "$EUID" -ne 0 ]; then
  echo -e "${YELLOW}Please run as root or with sudo${NC}"
  exit 1
fi

# Function to check and install Docker
install_docker() {
    if ! command -v docker &> /dev/null; then
        echo -e "${YELLOW}Installing Docker...${NC}"
        curl -fsSL https://get.docker.com -o get-docker.sh
        sh get-docker.sh
        rm get-docker.sh
        echo -e "${GREEN}Docker installed successfully.${NC}"
    else
        echo -e "${GREEN}Docker is already installed.${NC}"
    fi

    if ! command -v docker-compose &> /dev/null && ! docker compose version &> /dev/null; then
        echo -e "${YELLOW}Installing Docker Compose...${NC}"
        apt-get update && apt-get install -y docker-compose-plugin
        echo -e "${GREEN}Docker Compose installed successfully.${NC}"
    fi
}

install_docker

# Determine deployment directory
DEPLOY_DIR="/opt/urlupvps"

# Clone or update the repository
if [ -d "$DEPLOY_DIR" ]; then
    echo -e "${YELLOW}Directory $DEPLOY_DIR already exists. Updating via git pull...${NC}"
    cd "$DEPLOY_DIR"
    git pull origin main
else
    echo -e "${YELLOW}Cloning repository to $DEPLOY_DIR...${NC}"
    git clone https://github.com/akilaramal69-beep/urlupvps.git "$DEPLOY_DIR"
    cd "$DEPLOY_DIR"
fi

# Setup .env file
if [ ! -f .env ]; then
    echo -e "${YELLOW}No .env file found. Let's create one.${NC}"
    cp .env.example .env

    read -p "Enter your BOT_TOKEN: " bot_token
    read -p "Enter your API_ID: " api_id
    read -p "Enter your API_HASH: " api_hash
    read -p "Enter your OWNER_ID: " owner_id
    read -p "Enter your DATABASE_URL (MongoDB): " db_url
    read -p "Enter your LOG_CHANNEL ID: " log_channel

    sed -i "s/BOT_TOKEN=.*/BOT_TOKEN=${bot_token}/" .env
    sed -i "s/API_ID=.*/API_ID=${api_id}/" .env
    sed -i "s/API_HASH=.*/API_HASH=${api_hash}/" .env
    sed -i "s/OWNER_ID=.*/OWNER_ID=${owner_id}/" .env
    sed -i "s|DATABASE_URL=.*|DATABASE_URL=${db_url}|" .env
    sed -i "s/LOG_CHANNEL=.*/LOG_CHANNEL=${log_channel}/" .env

    echo -e "${GREEN}.env file configured successfully.${NC}"
else
    echo -e "${GREEN}.env file already exists. Skipping interactive setup.${NC}"
fi

# Setup Custom Domain (Caddy HTTPS)
echo -e "${YELLOW}------------------------------------------------${NC}"
echo -e "${YELLOW}Do you have a custom domain pointing to this server?${NC}"
echo -e "(This will automatically enable HTTPS/SSL via Caddy)"
read -p "[y/N]: " setup_domain

if [[ "$setup_domain" =~ ^[Yy]$ ]]; then
    read -p "Enter your domain name (e.g., bot.example.com): " custom_domain
    # Remove existing DOMAIN line if it exists to avoid duplicates
    sed -i '/^DOMAIN=/d' .env
    echo "DOMAIN=$custom_domain" >> .env
    echo -e "${GREEN}Domain $custom_domain configured successfully. HTTPS will be enabled!${NC}"
else
    # Remove existing DOMAIN line if it exists
    sed -i '/^DOMAIN=/d' .env
    echo "DOMAIN=:80" >> .env
    echo -e "${YELLOW}No domain provided. The bot will be accessible via HTTP on port 80 using this server's IP address.${NC}"
fi
echo -e "${YELLOW}------------------------------------------------${NC}"

# Start the bot
echo -e "${YELLOW}Starting the bot using Docker Compose...${NC}"
if docker compose version &> /dev/null; then
    docker compose up -d --build
else
    docker-compose up -d --build
fi

echo -e "${GREEN}✅ Deployment Complete!${NC}"
echo -e "${YELLOW}To view logs, run: cd $DEPLOY_DIR && docker compose logs -f${NC}"
