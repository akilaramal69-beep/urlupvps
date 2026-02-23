// State Variables
let tg = null;
let adController = null;
let selectedFormat = null;
let selectedMode = 'media';
let currentFormats = [];

// Safe Initialization
function initApp() {
    // 1. Initialize Telegram Web App with safety
    if (window.Telegram && window.Telegram.WebApp) {
        tg = window.Telegram.WebApp;
        tg.expand();
        console.log("Telegram SDK initialized.");
    } else {
        console.warn("Not running in Telegram. Features may be limited.");
        // Mock for browser testing
        tg = {
            expand: () => { },
            initDataUnsafe: {},
            HapticFeedback: { notificationOccurred: () => { } },
            close: () => { window.close(); }
        };
    }

    // 2. Initialize Ads
    initAds();

    // 3. UI Element Bindings
    setupUI();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
} else {
    initApp();
}

// UI Elements (Defined after DOM is ready)
let urlForm, linkInput, checkBtn, scanLoader, errorMsg;
let qualitySection, qualityList, modeSection, modeBtns, finalDownloadBtn;
let progressSection, progressAction, progressPercent, progressFill, progressBytes, progressSpeed, openTgBtn, filenameInput;

function setupUI() {
    urlForm = document.getElementById('urlForm');
    linkInput = document.getElementById('linkInput');
    checkBtn = document.getElementById('checkBtn');
    scanLoader = document.getElementById('scanLoader');
    errorMsg = document.getElementById('errorMsg');
    qualitySection = document.getElementById('qualitySection');
    qualityList = document.getElementById('qualityList');
    modeSection = document.getElementById('modeSection');
    modeBtns = document.querySelectorAll('.mode-btn');
    finalDownloadBtn = document.getElementById('finalDownloadBtn');
    progressSection = document.getElementById('progressSection');
    progressAction = document.getElementById('progressAction');
    progressPercent = document.getElementById('progressPercent');
    progressFill = document.getElementById('progressFill');
    progressBytes = document.getElementById('progressBytes');
    progressSpeed = document.getElementById('progressSpeed');
    openTgBtn = document.getElementById('openTgBtn');
    filenameInput = document.getElementById('filenameInput');

    // Attach Listeners
    urlForm.addEventListener('submit', handleScan);
    modeBtns.forEach(btn => btn.addEventListener('click', handleModeClick));
    finalDownloadBtn.addEventListener('click', handleFinalDownload);
}



// ── Adsgram SDK Initialization ──────────────────────────────────────────────
function initAds() {
    try {
        const blockId = window.APP_CONFIG?.adsgram_block_id || "int-23574";
        if (window.Adsgram) {
            adController = window.Adsgram.init({ blockId: blockId });
        }
    } catch (e) {
        console.error("Adsgram init error:", e);
    }
}

// ── UI Helpers ──
function showError(msg) {
    if (!errorMsg) return;
    errorMsg.innerText = msg;
    errorMsg.classList.remove('hidden');
}

function hideError() {
    if (!errorMsg) return;
    errorMsg.classList.add('hidden');
    errorMsg.innerText = "";
}

function renderQualityButtons(formats, title) {
    if (!qualityList) return;
    qualityList.innerHTML = '';

    if (!formats || formats.length === 0) {
        showError("No downloadable formats found.");
        return;
    }

    formats.forEach((f, index) => {
        const btn = document.createElement('button');
        btn.className = `qual-btn ${index === 0 ? 'selected' : ''}`;

        let labelText = `${f.ext}`;
        if (f.resolution) labelText += ` - ${f.resolution}`;
        if (f.filesize) labelText += ` (${f.filesize})`;

        btn.innerText = labelText;

        btn.addEventListener('click', () => {
            document.querySelectorAll('.qual-btn').forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');
            selectedFormat = f.format_id;
        });

        qualityList.appendChild(btn);
    });

    selectedFormat = formats[0].format_id;
    qualitySection.classList.remove('hidden');
    modeSection.classList.remove('hidden');
}

// ── Event Handlers ──

// Step 1: Scan URL and fetch formats
async function handleScan(e) {
    e.preventDefault();
    const url = linkInput.value.trim();
    if (!url) return showError("Please enter a valid URL.");

    hideError();
    qualitySection.classList.add('hidden');
    modeSection.classList.add('hidden');

    // UI Loading state
    checkBtn.querySelector('#btnText').innerText = "⏳ Processing...";
    scanLoader.classList.remove('hidden');
    checkBtn.disabled = true;

    try {
        const response = await fetch('/api/formats', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: url })
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Failed to fetch media details.");

        currentFormats = data.formats || [];
        renderQualityButtons(currentFormats, data.title || "");

    } catch (err) {
        showError(err.message);
    } finally {
        checkBtn.querySelector('#btnText').innerText = "🚀 Download";
        scanLoader.classList.add('hidden');
        checkBtn.disabled = false;
    }
}

// Step 2: Handle Mode Selection
function handleModeClick(e) {
    const btn = e.currentTarget;
    modeBtns.forEach(b => b.classList.remove('mode-selected'));
    btn.classList.add('mode-selected');
    selectedMode = btn.dataset.mode;
}

// Step 3: Global Action - Start Final Download with Ads
async function handleFinalDownload() {
    const url = linkInput.value.trim();
    const userId = tg?.initDataUnsafe?.user?.id || 0;

    // Show Adsgram Interstitial before final download
    if (adController) {
        adController.show().then((result) => {
            console.log("Ad finished:", result);
            startFinalDownload(url, userId);
        }).catch((err) => {
            console.warn("Ad error/skip:", err);
            startFinalDownload(url, userId); // Proceed anyway
        });
    } else {
        startFinalDownload(url, userId);
    }
}

async function startFinalDownload(url, userId) {
    if (!url) return;

    finalDownloadBtn.innerText = "⏳ Submitting...";
    finalDownloadBtn.disabled = true;

    try {
        const response = await fetch('/api/download', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                url: url,
                chat_id: userId,
                format_id: selectedFormat,
                mode: selectedMode,
                filename: filenameInput.value.trim()
            })
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Failed to submit task.");

        // Show Live Progress UI
        urlForm.classList.add('hidden');
        qualitySection.classList.add('hidden');
        modeSection.classList.add('hidden');
        progressSection.classList.remove('hidden');

        // Notify Telegram we're done (triggers haptic feedback)
        tg.HapticFeedback.notificationOccurred('success');

        // Start polling loop
        startProgressPolling(userId);

    } catch (err) {
        alert("Error: " + err.message);
        finalDownloadBtn.innerText = "🚀 Beam to Chat";
        finalDownloadBtn.disabled = false;
    }
}

// ── Step 5: Live Progress Polling ──
function startProgressPolling(userId) {
    const pollInterval = setInterval(async () => {
        try {
            const resp = await fetch(`/api/progress?user_id=${userId}`);
            if (!resp.ok) return;

            const data = await resp.json();

            if (data.action === "idle") return; // Not started yet

            // Check for error state from backend
            if (data.action.startsWith("Error:")) {
                clearInterval(pollInterval);
                progressAction.innerText = data.action;
                progressAction.style.color = "var(--danger)";
                progressPercent.innerText = "❌";
                progressFill.style.background = "var(--danger)";
                tg.HapticFeedback.notificationOccurred('error');
                return;
            }

            // Update DOM
            progressAction.style.color = "var(--button-color)";

            // If at low percentage and just initializing, show Preparing
            let actionText = data.action;
            if (data.percentage < 5 && actionText.toLowerCase().includes("initializing")) {
                actionText = "🚀 Preparing Download...";
            }
            progressAction.innerText = actionText;

            const displayPct = parseFloat(data.percentage).toFixed(1);
            progressPercent.innerText = `${displayPct}%`;
            progressFill.style.transform = `scaleX(${data.percentage / 100})`;

            if (data.current) {
                progressBytes.innerText = `${data.current} / ${data.total}`;
            }
            if (data.speed) {
                progressSpeed.innerText = data.speed;
            }

            // Check for completion
            if (data.action === "Complete" || data.percentage >= 100) {
                clearInterval(pollInterval);
                progressAction.innerText = "File is ready in your chat! ✅";
                openTgBtn.classList.remove('hidden');

                // Clicking "Get Processed File" closes the Mini App so the user can see the file in chat
                openTgBtn.addEventListener('click', () => {
                    tg.close();
                });
                tg.HapticFeedback.notificationOccurred('success');
            }

        } catch (e) {
            console.error("Polling error", e);
        }
    }, 1500); // 1.5 second UI updates
}
