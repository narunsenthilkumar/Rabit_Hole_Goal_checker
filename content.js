// content.js

// --- State ---
let currentGoal = null;
let isInterventionActive = false;
let tempAllowedUrl = null;

// --- Config ---
// Stop words to ignore during keyword matching
const STOP_WORDS = new Set(['a', 'an', 'the', 'how', 'to', 'in', 'on', 'at', 'for', 'of', 'with', 'by', 'video', 'tutorial']);

// --- Initialization ---
(async function init() {
    const result = await chrome.storage.local.get(['currentGoal']);
    currentGoal = result.currentGoal;

    if (!currentGoal) {
        showGoalPrompt();
    } else {
        // Goal exists, start guarding
        console.log("Rabbit Hole Preventer: Guarding for goal:", currentGoal);
    }

    // Listen for storage changes (e.g., reset from popup)
    chrome.storage.onChanged.addListener((changes, namespace) => {
        if (namespace === 'local' && changes.currentGoal) {
            currentGoal = changes.currentGoal.newValue;
            if (!currentGoal) {
                showGoalPrompt();
            }
        }
    });

    // Attach navigation guard
    attachGuard();
})();

// --- UI Generators ---

function createOverlayRoot(id) {
    const root = document.createElement('div');
    root.id = id;
    root.className = 'rhp-overlay-root';

    const backdrop = document.createElement('div');
    backdrop.className = 'rhp-backdrop';
    root.appendChild(backdrop);

    return { root, backdrop };
}

function showGoalPrompt() {
    if (document.getElementById('rhp-goal-prompt')) return;

    const { root } = createOverlayRoot('rhp-goal-prompt');

    const modal = document.createElement('div');
    modal.className = 'rhp-modal';
    modal.innerHTML = `
    <h1 class="rhp-title">Purpose Check</h1>
    <p class="rhp-subtitle">Where are you heading? Set a clear intention for this session prevents the rabbit hole.</p>
    <input type="text" class="rhp-input" placeholder="e.g. Learn Pivot Tables" autofocus>
    <button class="rhp-btn rhp-btn-primary">Set Goal</button>
  `;

    const input = modal.querySelector('input');
    const btn = modal.querySelector('button');

    const submit = () => {
        const goal = input.value.trim();
        if (goal) {
            chrome.storage.local.set({ currentGoal: goal });
            root.remove();
        }
    };

    btn.onclick = submit;
    input.onkeydown = (e) => {
        if (e.key === 'Enter') submit();
    };

    root.appendChild(modal);
    document.body.appendChild(root);

    // Trap focus
    input.focus();
}

function showIntervention(targetTitle, targetUrl, onProceed, onCancel) {
    if (isInterventionActive) return;
    isInterventionActive = true;

    const { root } = createOverlayRoot('rhp-intervention');

    const modal = document.createElement('div');
    modal.className = 'rhp-modal';

    // Highlight keywords match/mismatch could be cool, but keep simple for now
    modal.innerHTML = `
    <h1 class="rhp-title">Wait a moment...</h1>
    <p class="rhp-subtitle">
      Your goal is: <strong style="color: #fff">${currentGoal}</strong><br>
      This link is: <strong style="color: #fff">${targetTitle}</strong>
    </p>
    <p class="rhp-subtitle" style="font-size: 18px; color: #a5b4fc;">
      Does this actually help you achieve your goal?
    </p>
    <div class="rhp-btn-group">
      <button id="rhp-cancel" class="rhp-btn rhp-btn-secondary">No, go back</button>
      <button id="rhp-proceed" class="rhp-btn rhp-btn-primary">Yes, it's relevant</button>
    </div>
  `;

    root.appendChild(modal);
    document.body.appendChild(root);

    document.getElementById('rhp-cancel').onclick = () => {
        root.remove();
        isInterventionActive = false;
        onCancel();
    };

    document.getElementById('rhp-proceed').onclick = () => {
        root.remove();
        isInterventionActive = false;
        onProceed();
    };
}

// --- Logic ---

function checkRelevance(text, goal) {
    if (!text || !goal) return false;

    const cleanText = (str) => str.toLowerCase().replace(/[^\w\s]/g, '');
    const goalTokens = cleanText(goal).split(/\s+/).filter(w => !STOP_WORDS.has(w));
    const textTokens = cleanText(text).split(/\s+/);

    // Heuristic: At least one significant keyword matches
    // Or if goal is very short, exact match (relaxed)

    if (goalTokens.length === 0) return true; // Fallback

    const match = goalTokens.some(token => textTokens.includes(token));

    // Debug log
    // console.log(`Checking "${text}" against "${goal}" -> Match: ${match}`);

    return match;
}

function attachGuard() {
    // Use capture phase to intercept clicks before YouTube's router handles them
    document.body.addEventListener('click', async (e) => {
        if (!currentGoal) return;

        // Find closest anchor tag
        const anchor = e.target.closest('a');
        if (!anchor) return;

        // Ignore internal links that are likely not videos (e.g. settings, empty hrefs)
        const href = anchor.href;
        if (!href || href === window.location.href) return;

        // Identify Video Links (YouTube specific)
        const isVideoLink = href.includes('/watch') || href.includes('/shorts');
        if (!isVideoLink) return;

        // Check if we already allowed this URL (user clicked "Yes")
        if (tempAllowedUrl === href) {
            tempAllowedUrl = null; // Reset
            return;
        }

        // Attempt to find title text
        // On YouTube, the anchor usually contains the title element #video-title 
        // OR we can look for siblings / aria-labels
        let title = anchor.innerText.trim();
        if (!title) {
            // Try fallback to title attribute or aria-label
            title = anchor.getAttribute('title') || anchor.getAttribute('aria-label') || "";
        }

        // Sometimes the click handles click on the image container, traverse to find title?
        // Actually, usually on YT, the title is in a separate anchor than the thumbnail, 
        // BUT the thumbnails also link to video. We should check thumbnail clicks too.
        // If it's a thumbnail with no text, we might need to find the related title in the parent container.
        // e.g. ytd-rich-item-renderer -> ytd-rich-grid-media -> ...

        if (!title && anchor.id === 'thumbnail') {
            // It's a thumbnail. Try to find the title in the same card container.
            // Move up to `ytd-rich-item-renderer` or `ytd-compact-video-renderer`
            const card = anchor.closest('ytd-rich-item-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, ytd-video-renderer');
            if (card) {
                const titleEl = card.querySelector('#video-title');
                if (titleEl) title = titleEl.innerText.trim();
            }
        }

        if (!title) {
            // If we really can't find a title, maybe let it slide or block it? 
            // Let's block to be safe if it's a video.
            title = "Unknown Video";
        }

        // Check relevance
        const isRelevant = checkRelevance(title, currentGoal);

        if (!isRelevant) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();

            showIntervention(
                title,
                href,
                () => {
                    // Proceed
                    tempAllowedUrl = href;
                    // Simulate click or navigate
                    // Since we stopped propagation, YouTube SPA router might not catch a simulated click easily if listeners were compromised.
                    // Safest is to just set location location.href, which triggers a full load (slower but safer)
                    // OR try `anchor.click()` again but we need to ensure we don't catch it again.
                    // We set `tempAllowedUrl` so next click passes.
                    anchor.click();
                },
                () => {
                    // Cancelled, do nothing
                }
            );
        }

    }, true); // Capture phase is CRITICAL
}
