// Notification Analytics Client Example
// This example demonstrates how to use the notification analytics API

const API_BASE = 'http://localhost:3000/api';

// Example user credentials (you'll need to register first)
const credentials = {
  email: 'admin@example.com',
  password: 'Password123!'
};

let authToken = null;

// Login to get auth token
async function login() {
  try {
    const response = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(credentials)
    });
    
    const data = await response.json();
    
    if (data.success) {
      authToken = data.accessToken;
      console.log('✅ Login successful');
      return true;
    } else {
      console.error('❌ Login failed:', data.message);
      return false;
    }
  } catch (error) {
    console.error('❌ Login error:', error);
    return false;
  }
}

// Get notification analytics dashboard
async function getAnalyticsDashboard() {
  try {
    const response = await fetch(`${API_BASE}/notifications/analytics/dashboard`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${authToken}`
      }
    });
    
    const data = await response.json();
    
    if (data.success) {
      console.log('📊 Notification Analytics Dashboard:');
      console.log('- Real-time metrics:', data.data.realTime);
      console.log('- Analytics report:', data.data.analytics);
      console.log('- Insights count:', data.data.insights.length);
      console.log('- Last updated:', new Date(data.data.lastUpdated).toLocaleString());
    } else {
      console.error('❌ Failed to get analytics dashboard:', data.message);
    }
  } catch (error) {
    console.error('❌ Analytics dashboard error:', error);
  }
}

// Get real-time notification metrics
async function getRealTimeMetrics() {
  try {
    const response = await fetch(`${API_BASE}/notifications/analytics/metrics/real-time`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${authToken}`
      }
    });
    
    const data = await response.json();
    
    if (data.success) {
      console.log('⚡ Real-time Notification Metrics:');
      console.log('- Timestamp:', new Date(data.data.timestamp).toLocaleString());
      console.log('- Rates per minute:', data.data.ratesPerMinute);
      console.log('- Active channels:', data.data.activeChannels.length);
      console.log('- Top content items:', data.data.topContent.length);
      console.log('- System health:', data.data.systemHealth);
      console.log('- Active alerts:', data.data.alerts.length);
    } else {
      console.error('❌ Failed to get real-time metrics:', data.message);
    }
  } catch (error) {
    console.error('❌ Real-time metrics error:', error);
  }
}

// Generate analytics report
async function generateAnalyticsReport() {
  try {
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - 7 * 24 * 60 * 60 * 1000); // Last 7 days
    
    const response = await fetch(`${API_BASE}/notifications/analytics/report?start=${startDate.toISOString()}&end=${endDate.toISOString()}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${authToken}`
      }
    });
    
    const data = await response.json();
    
    if (data.success) {
      console.log('📈 Notification Analytics Report (Last 7 days):');
      console.log('- Time range:', data.data.timeRange);
      console.log('- Overview metrics:', data.data.overview);
      console.log('- Channel performance:', data.data.channelPerformance.length + ' channels');
      console.log('- User engagement:', data.data.userEngagement);
      console.log('- Insights:', data.data.insights.length);
      console.log('- Recommendations:', data.data.recommendations.length);
      console.log('- Generation time:', data.data.generationTime + 'ms');
    } else {
      console.error('❌ Failed to generate analytics report:', data.message);
    }
  } catch (error) {
    console.error('❌ Analytics report error:', error);
  }
}

// Get notification insights
async function getNotificationInsights() {
  try {
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - 24 * 60 * 60 * 1000); // Last 24 hours
    
    const response = await fetch(`${API_BASE}/notifications/analytics/insights?start=${startDate.toISOString()}&end=${endDate.toISOString()}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${authToken}`
      }
    });
    
    const data = await response.json();
    
    if (data.success) {
      console.log('💡 Notification Insights (Last 24 hours):');
      data.data.insights.forEach((insight, index) => {
        console.log(`${index + 1}. ${insight.title} (${insight.severity})`);
        console.log(`   ${insight.description}`);
        console.log(`   Impact: ${(insight.impact * 100).toFixed(1)}%, Confidence: ${(insight.confidence * 100).toFixed(1)}%`);
        if (insight.actionable && insight.recommendations) {
          console.log(`   Recommendations: ${insight.recommendations.slice(0, 2).join(', ')}`);
        }
        console.log('');
      });
    } else {
      console.error('❌ Failed to get notification insights:', data.message);
    }
  } catch (error) {
    console.error('❌ Notification insights error:', error);
  }
}

// Record notification event
async function recordNotificationEvent() {
  try {
    const eventData = {
      event: 'opened',
      notificationId: '01234567890123456789012345', // Example ULID
      channel: 'email',
      metadata: {
        deviceType: 'desktop',
        location: 'dashboard',
        timestamp: new Date().toISOString()
      }
    };
    
    const response = await fetch(`${API_BASE}/notifications/analytics/events`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(eventData)
    });
    
    const data = await response.json();
    
    if (data.success) {
      console.log('📝 Notification event recorded successfully');
    } else {
      console.error('❌ Failed to record notification event:', data.message);
    }
  } catch (error) {
    console.error('❌ Record event error:', error);
  }
}

// Demo different event types
async function demoEventRecording() {
  console.log('📝 Recording different notification events...');
  
  const events = [
    { event: 'sent', channel: 'email' },
    { event: 'delivered', channel: 'email' },
    { event: 'opened', channel: 'email' },
    { event: 'clicked', channel: 'email' },
    { event: 'sent', channel: 'push' },
    { event: 'delivered', channel: 'push' },
    { event: 'opened', channel: 'push' }
  ];
  
  for (const eventData of events) {
    try {
      const response = await fetch(`${API_BASE}/notifications/analytics/events`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          ...eventData,
          notificationId: `0123456789012345678901234${Math.floor(Math.random() * 10)}`,
          metadata: {
            deviceType: Math.random() > 0.5 ? 'mobile' : 'desktop',
            location: Math.random() > 0.5 ? 'app' : 'web',
            timestamp: new Date().toISOString()
          }
        })
      });
      
      const data = await response.json();
      
      if (data.success) {
        console.log(`✅ Recorded ${eventData.event} event for ${eventData.channel}`);
      } else {
        console.error(`❌ Failed to record ${eventData.event} event:`, data.message);
      }
    } catch (error) {
      console.error(`❌ Error recording ${eventData.event} event:`, error);
    }
    
    // Small delay between events
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}

// Main execution
async function main() {
  console.log('🚀 Starting Notification Analytics Demo...\n');
  
  // Login first
  const loginSuccess = await login();
  if (!loginSuccess) {
    console.log('❌ Cannot proceed without authentication');
    return;
  }
  
  console.log('\n=== NOTIFICATION ANALYTICS DEMO ===');
  
  // Get analytics dashboard
  await getAnalyticsDashboard();
  
  console.log('\n--- Real-time Metrics ---');
  await getRealTimeMetrics();
  
  console.log('\n--- Analytics Report ---');
  await generateAnalyticsReport();
  
  console.log('\n--- Notification Insights ---');
  await getNotificationInsights();
  
  console.log('\n--- Event Recording Demo ---');
  await demoEventRecording();
  
  // Wait a bit and check real-time metrics again
  console.log('\n--- Updated Real-time Metrics ---');
  await new Promise(resolve => setTimeout(resolve, 1000));
  await getRealTimeMetrics();
  
  console.log('\n✅ Demo completed successfully!');
  console.log('\n📝 Key Features Demonstrated:');
  console.log('• Notification analytics dashboard');
  console.log('• Real-time notification metrics');
  console.log('• Analytics report generation');
  console.log('• Actionable insights and recommendations');
  console.log('• Event tracking for analytics');
  console.log('• Multiple notification channels');
  console.log('• Performance monitoring');
}

// Handle errors gracefully
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// Run the demo
main().catch(console.error); 