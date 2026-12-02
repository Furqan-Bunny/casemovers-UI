// Test script to manually start auto-sync scheduler
// Run this in browser console or with node

async function startAutoSync() {
  try {
    const response = await fetch('http://localhost:3000/api/admin/monday/auto-sync/status', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action: 'start' })
    });
    
    const result = await response.json();
    return result;
  } catch (error) {
  }
}

async function checkStatus() {
  try {
    const response = await fetch('http://localhost:3000/api/admin/monday/auto-sync/status');
    const result = await response.json();
    return result;
  } catch (error) {
  }
}

async function triggerSync() {
  try {
    const response = await fetch('http://localhost:3000/api/admin/monday/auto-sync/status', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action: 'trigger' })
    });
    
    const result = await response.json();
    return result;
  } catch (error) {
  }
}

// If running in Node.js
if (typeof window === 'undefined') {
  const fetch = require('node-fetch');
  
  // Start the scheduler
  startAutoSync().then(() => {
    
    // Check status after 2 seconds
    setTimeout(() => {
      checkStatus();
    }, 2000);
  });
} else {
  // If running in browser console
}