document.addEventListener('DOMContentLoaded', () => {
  const goalDisplay = document.getElementById('goal-display');
  const resetBtn = document.getElementById('reset-btn');

  // Load current goal on open
  chrome.storage.local.get(['currentGoal'], (result) => {
    if (result.currentGoal) {
      goalDisplay.textContent = `"${result.currentGoal}"`;
      goalDisplay.classList.add('status-active');
    } else {
      goalDisplay.textContent = "No active goal.";
      goalDisplay.classList.add('status-idle');
    }
  });

  // Reset logic
  resetBtn.addEventListener('click', () => {
    chrome.storage.local.remove('currentGoal', () => {
      goalDisplay.textContent = "No active goal.";
      goalDisplay.classList.remove('status-active');
      goalDisplay.classList.add('status-idle');
      
      // Notify active tab content script if needed? 
      // Actually simple removal is enough, checking logic will handle it on next navigation or reload.
      // But for better UX, we could reload the active tab
      chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
          if(tabs[0] && tabs[0].url.includes("youtube.com")) {
            chrome.tabs.reload(tabs[0].id);
          }
      });
    });
  });
});
