// Simple test server
console.log("Starting test server...");

const server = Bun.serve({
  port: 12345,
  fetch(req) {
    return new Response("Hello from test server!");
  },
});

console.log(`Test server running at http://localhost:${server.port}`);

// Keep the process running
await new Promise(() => {}); 