import { createServer } from 'http';
import { parse } from 'url';
import next from 'next';
import { Server } from 'socket.io';

const dev = process.env.NODE_ENV !== 'production';
const app = next({ dev });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const server = createServer((req, res) => {
    const parsedUrl = parse(req.url!, true);
    handle(req, res, parsedUrl);
  });

  const io = new Server(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST']
    }
  });

  io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);

    socket.on('disconnect', () => {
      console.log('Client disconnected:', socket.id);
    });
  });

  // Simulate real-time global activity for layers without open APIs
  setInterval(() => {
    const layers = ['shipping', 'traffic', 'space', 'economic', 'technology', 'exploration'];
    const randomLayer = layers[Math.floor(Math.random() * layers.length)];
    const lat = (Math.random() * 180) - 90;
    const lng = (Math.random() * 360) - 180;
    const id = Math.random().toString(36).substring(7);
    const timestamp = new Date().toISOString();

    let data: any = {};
    
    switch (randomLayer) {
      case 'shipping':
        data = {
          vesselName: ['Oceanic', 'Sea Trader', 'Marine Pearl', 'Cargo King'][Math.floor(Math.random() * 4)],
          type: ['Cargo', 'Tanker', 'Passenger', 'Fishing'][Math.floor(Math.random() * 4)],
          speed: Math.floor(Math.random() * 20) + 5,
        };
        break;
      case 'traffic':
        data = {
          congestionLevel: ['High', 'Severe', 'Moderate'][Math.floor(Math.random() * 3)],
          road: `Highway ${Math.floor(Math.random() * 100)}`,
        };
        break;
      case 'space':
        data = {
          object: ['ISS', 'Starlink Satellite', 'Weather Satellite', 'Hubble'][Math.floor(Math.random() * 4)],
          altitude: `${Math.floor(Math.random() * 500) + 300}km`,
        };
        break;
      case 'economic':
        data = {
          market: ['NYSE', 'LSE', 'TSE', 'SSE'][Math.floor(Math.random() * 4)],
          change: `${(Math.random() * 4 - 2).toFixed(2)}%`,
        };
        break;
      case 'technology':
        data = {
          event: ['Server Outage', 'Data Breach', 'New Data Center', 'Fiber Cut'][Math.floor(Math.random() * 4)],
          company: ['TechCorp', 'CloudNet', 'DataSys', 'GlobalWeb'][Math.floor(Math.random() * 4)],
        };
        break;
      case 'exploration':
        data = {
          expedition: ['Deep Sea Probe', 'Arctic Survey', 'Cave Mapping', 'Oceanic Research'][Math.floor(Math.random() * 4)],
          depth: `${Math.floor(Math.random() * 5000)}m`,
        };
        break;
    }

    io.emit('realtime-event', {
      id,
      layer: randomLayer,
      lat,
      lng,
      timestamp,
      data
    });
  }, 3000); // Emit a new event every 3 seconds

  const port = process.env.PORT || 3000;
  server.listen(port, () => {
    console.log(`> Ready on http://localhost:${port}`);
  });
});
