(() => {
    const SESSION_KEY = "queueflow.session";
    const app = document.getElementById("app");
    const accountNav = document.getElementById("account-nav");
    const toast = document.getElementById("toast");
    let session = readSession();
    let currentView = session ? "dashboard" : "browse";
    let authMode = "login";
    let joiningQueueId = "";
    let toastTimer;
    const socket = typeof window.io === "function" ? window.io() : null;
    const watchedQueues = new Set();

    function readSession() {
        try {
            const value = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
            return value && value.token && value.user ? value : null;
        } catch (error) {
            sessionStorage.removeItem(SESSION_KEY);
            return null;
        }
    }

    function escapeHtml(value) {
        return String(value || "").replace(/[&<>"']/g, (character) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]);
    }

    async function request(path, options = {}) {
        const headers = {
            "Content-Type": "application/json",
            "Accept": "application/json"
        };
        if (session && session.token) {
            headers.Authorization = `Bearer ${session.token}`;
        }

        let response;
        try {
            response = await fetch(`https://queueflow-8twf.onrender.com/api${path}`, {
                method: options.method || "GET",
                headers,
                body: options.body === undefined ? undefined : JSON.stringify(options.body)
            });
        } catch (error) {
            const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
            const guidance = isLocal
                ? "Start QueueFlow with `npm run dev` and open http://localhost:5000."
                : "Check that the QueueFlow server is online.";
            throw new Error(`Cannot reach the QueueFlow API. ${guidance}`);
        }
        const responseBody = await response.text();
        let data;
        try {
            data = JSON.parse(responseBody);
        } catch (error) {
            throw new Error(`The server returned an invalid response (HTTP ${response.status})`);
        }
        if (!response.ok) {
            if (response.status === 401 && session) {
                signOut(false);
            }
            throw new Error(data && data.message || `Request failed (${response.status})`);
        }
        return data;
    }

    function showToast(message, isError = false) {
        window.clearTimeout(toastTimer);
        toast.textContent = message;
        toast.classList.toggle("error", isError);
        toast.classList.add("visible");
        toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 3200);
    }

    function initials(value) {
        return escapeHtml((value || "Q").trim().charAt(0).toUpperCase());
    }

    function updateAccountNav() {
        if (session) {
            accountNav.innerHTML = `
                <span class="user-chip">Hi, ${escapeHtml(session.user.name)}</span>
                <button class="button button-small button-secondary" type="button" data-action="logout">Sign out</button>
            `;
        } else {
            accountNav.innerHTML = `
                <button class="button button-small" type="button" data-action="login">Sign in</button>
            `;
        }
    }

    function watchQueues(queues) {
        if (!socket) {
            return;
        }
        queues.forEach((queue) => {
            if (queue.id && !watchedQueues.has(queue.id)) {
                watchedQueues.add(queue.id);
                socket.emit("join-queue", queue.id);
            }
        });
    }

    function queueCard(queue) {
        const paused = queue.status === "paused";
        const isJoining = joiningQueueId === queue.id;
        return `
            <article class="queue-card">
                <div class="queue-card-top">
                    <span class="queue-icon" aria-hidden="true">${initials(queue.name)}</span>
                    <span class="status-pill ${escapeHtml(queue.status)}">${escapeHtml(queue.status)}</span>
                </div>
                <h3>${escapeHtml(queue.name)}</h3>
                <p class="queue-description">${escapeHtml(queue.description || "A smoother way to wait your turn.")}</p>
                <div class="queue-meta">
                    <span>${queue.location ? `⌖ ${escapeHtml(queue.location)}` : "Open to visitors"}</span>
                    <span><strong>${Number(queue.waitingCount) || 0}</strong> waiting</span>
                </div>
                <button class="button ${isJoining ? "button-secondary" : ""}" type="button"
                    data-action="${isJoining ? "cancel-join" : "join"}" data-id="${escapeHtml(queue.id)}"
                    ${paused ? "disabled" : ""}>
                    ${paused ? "Temporarily paused" : isJoining ? "Cancel" : "Join this queue"}
                </button>
                <form class="join-form" data-form="join" data-id="${escapeHtml(queue.id)}" ${isJoining ? "" : "hidden"}>
                    <div class="form-field">
                        <label for="visitor-name-${escapeHtml(queue.id)}">Your name</label>
                        <input id="visitor-name-${escapeHtml(queue.id)}" name="name" maxlength="80" required autocomplete="name" placeholder="e.g. Alex">
                    </div>
                    <div class="form-field">
                        <label for="visitor-phone-${escapeHtml(queue.id)}">Phone <span class="muted">(optional)</span></label>
                        <input id="visitor-phone-${escapeHtml(queue.id)}" name="phone" maxlength="32" autocomplete="tel" placeholder="For queue updates">
                    </div>
                    <div class="button-row">
                        <button class="button button-small" type="submit">Get my ticket</button>
                    </div>
                </form>
            </article>
        `;
    }

    async function renderBrowse() {
        currentView = "browse";
        joiningQueueId = "";
        app.innerHTML = `
            <section class="hero">
                <div class="hero-copy">
                    <span class="eyebrow"><span class="eyebrow-dot"></span> The wait is over</span>
                    <h1>Your place in line, <span>made simple.</span></h1>
                    <p>Join a queue from wherever you are. See your place, track the wait, and get on with your day.</p>
                    <div class="hero-actions">
                        <a class="button" href="#queues" data-action="scroll-queues">Find a queue <span aria-hidden="true">→</span></a>
                        <button class="button button-secondary" type="button" data-action="dashboard">Run a business</button>
                    </div>
                </div>
                <div class="hero-visual" aria-hidden="true">
                    <div class="ticket-stack">
                        <div class="ticket-top"><span>YOUR DIGITAL TICKET</span><span class="live-pill">LIVE</span></div>
                        <div class="ticket-number">A024</div>
                        <p class="ticket-caption">You’re in line. We’ll keep your place.</p>
                        <div class="ticket-divider"></div>
                        <div class="ticket-bottom"><span>Currently serving</span><strong>A021</strong></div>
                    </div>
                </div>
            </section>
            <section id="queues">
                <div class="section-heading">
                    <div><h2>Queues near you</h2><p>Pick a queue and save your spot in seconds.</p></div>
                    <button class="text-button" type="button" data-action="refresh">Refresh list ↻</button>
                </div>
                <div id="public-queues" class="queue-grid">
                    <div class="empty-state"><span class="spinner"></span><p>Finding open queues…</p></div>
                </div>
            </section>
        `;
        await loadPublicQueues();
    }

    async function loadPublicQueues() {
        const container = document.getElementById("public-queues");
        if (!container) {
            return;
        }
        try {
            const data = await request("/queues");
            if (!document.getElementById("public-queues")) {
                return;
            }
            watchQueues(data.queues);
            container.innerHTML = data.queues.length
                ? data.queues.map(queueCard).join("")
                : `<div class="empty-state"><h3>No queues are open yet</h3><p>Check back soon, or sign in to create a queue for your business.</p></div>`;
        } catch (error) {
            container.innerHTML = `<div class="empty-state"><h3>Couldn’t load queues</h3><p>${escapeHtml(error.message)}</p><button class="button button-small button-secondary" data-action="refresh" type="button">Try again</button></div>`;
        }
    }

    function renderAuth(mode = "login") {
        currentView = "auth";
        authMode = mode;
        const isRegister = authMode === "register";
        app.innerHTML = `
            <section class="auth-layout">
                <div class="auth-copy">
                    <span class="eyebrow"><span class="eyebrow-dot"></span> A little more breathing room</span>
                    <h1>${isRegister ? "Make waiting work for you." : "Welcome back."}</h1>
                    <p>${isRegister
                        ? "Create an account to run your own queue and give every visitor a clearer, calmer experience."
                        : "Sign in to manage your queues and keep your day moving."}</p>
                </div>
                <div class="auth-card">
                    <h2>${isRegister ? "Create your account" : "Sign in"}</h2>
                    <p class="form-subtitle">${isRegister ? "It only takes a moment to get started." : "Your queues are right where you left them."}</p>
                    <form id="auth-form">
                        ${isRegister ? `
                            <div class="form-field"><label for="auth-name">Full name</label><input id="auth-name" name="name" autocomplete="name" maxlength="80" required></div>
                        ` : ""}
                        <div class="form-field"><label for="auth-email">Email address</label><input id="auth-email" name="email" type="email" autocomplete="email" maxlength="254" required></div>
                        ${isRegister ? `
                            <div class="form-field"><label for="auth-phone">Phone <span class="muted">(optional)</span></label><input id="auth-phone" name="phone" type="tel" autocomplete="tel" maxlength="32"></div>
                        ` : ""}
                        <div class="form-field"><label for="auth-password">Password</label><input id="auth-password" name="password" type="password" autocomplete="${isRegister ? "new-password" : "current-password"}" minlength="8" maxlength="128" required></div>
                        <button class="button" type="submit">${isRegister ? "Create account" : "Sign in"} <span aria-hidden="true">→</span></button>
                    </form>
                    <p class="auth-switch">${isRegister ? "Already have an account?" : "New to QueueFlow?"}
                        <button class="text-button" type="button" data-action="${isRegister ? "login" : "register"}">${isRegister ? "Sign in" : "Create an account"}</button>
                    </p>
                </div>
            </section>
        `;
    }

    async function renderDashboard() {
        currentView = "dashboard";
        if (!session) {
            renderAuth("login");
            showToast("Sign in to manage your queues");
            return;
        }
        app.innerHTML = `
            <section class="dashboard-heading">
                <div><span class="eyebrow"><span class="eyebrow-dot"></span> Operator dashboard</span><h1>Your queues, at a glance.</h1><p>Create a queue, call the next visitor, and keep the line moving.</p></div>
                <button class="button button-secondary" type="button" data-action="browse">Browse public queues</button>
            </section>
            <section class="dashboard-layout">
                <div class="panel create-panel">
                    <h2>Create a queue</h2>
                    <p class="panel-intro">Set up a public queue for your store, clinic, service desk, or event.</p>
                    <form id="create-queue-form">
                        <div class="form-field"><label for="queue-name">Queue name</label><input id="queue-name" name="name" maxlength="80" required placeholder="e.g. Downtown Clinic"></div>
                        <div class="form-field"><label for="queue-description">What is this queue for?</label><textarea id="queue-description" name="description" maxlength="500" placeholder="Give visitors a little context"></textarea></div>
                        <div class="form-field"><label for="queue-location">Location <span class="muted">(optional)</span></label><input id="queue-location" name="location" maxlength="120" placeholder="Street or neighborhood"></div>
                        <button class="button" type="submit">Create queue <span aria-hidden="true">＋</span></button>
                    </form>
                </div>
                <div>
                    <div class="panel" style="margin-bottom: 14px">
                        <h2>Your active queues</h2>
                        <p class="panel-intro">Live status and visitor controls for queues you own.</p>
                        <div id="managed-queues" class="managed-queues"><div class="loading-state"><span class="spinner"></span> Loading your queues…</div></div>
                    </div>
                </div>
            </section>
        `;
        await loadManagedQueues();
    }

    async function loadManagedQueues() {
        const container = document.getElementById("managed-queues");
        if (!container) {
            return;
        }
        try {
            const data = await request("/queues/mine");
            if (!document.getElementById("managed-queues")) {
                return;
            }
            watchQueues(data.queues);
            const queueData = await Promise.all(data.queues.map(async (queue) => {
                const tokenData = await request(`/queues/${encodeURIComponent(queue.id)}/tokens`);
                return { ...queue, tokens: tokenData.tokens };
            }));
            if (!document.getElementById("managed-queues")) {
                return;
            }
            container.innerHTML = queueData.length
                ? queueData.map(managedQueueCard).join("")
                : `<div class="empty-state"><h3>Your first queue starts here</h3><p>Use the form to create a queue for your visitors.</p></div>`;
        } catch (error) {
            container.innerHTML = `<div class="empty-state"><h3>Couldn’t load your queues</h3><p>${escapeHtml(error.message)}</p><button class="button button-small button-secondary" data-action="refresh" type="button">Try again</button></div>`;
        }
    }

    function managedQueueCard(queue) {
        const activeToken = queue.tokens.find((token) => token.status === "serving");
        const waiting = queue.tokens.filter((token) => token.status === "waiting");
        const toggleStatus = queue.status === "open" ? "paused" : "open";
        const toggleLabel = queue.status === "open" ? "Pause queue" : "Reopen queue";
        return `
            <article class="managed-card">
                <div class="managed-card-header">
                    <div><h3>${escapeHtml(queue.name)}</h3><p>${escapeHtml(queue.location || queue.description || "QueueFlow public queue")}</p></div>
                    <span class="status-pill ${escapeHtml(queue.status)}">${escapeHtml(queue.status)}</span>
                </div>
                <div class="queue-stats">
                    <div class="stat-box"><span>Waiting</span><strong>${Number(queue.waitingCount) || 0}</strong></div>
                    <div class="stat-box"><span>Now serving</span><strong>${queue.servingNumber ? `#${queue.servingNumber}` : "—"}</strong></div>
                    <div class="stat-box"><span>Queue status</span><strong>${escapeHtml(queue.status)}</strong></div>
                </div>
                <div class="token-list">
                    ${activeToken ? `<div class="token-row"><span><strong>#${activeToken.number}</strong> · ${escapeHtml(activeToken.customerName)}</span><em>Serving</em></div>` : ""}
                    ${waiting.slice(0, 4).map((token) => `<div class="token-row"><span><strong>#${token.number}</strong> · ${escapeHtml(token.customerName)}</span><em>Waiting</em></div>`).join("")}
                    ${!activeToken && !waiting.length ? `<div class="token-row"><span>No visitors waiting right now</span></div>` : ""}
                    ${waiting.length > 4 ? `<div class="token-row"><span>And ${waiting.length - 4} more visitors</span></div>` : ""}
                </div>
                <div class="managed-actions">
                    <button class="button button-small" type="button" data-action="call-next" data-id="${escapeHtml(queue.id)}"
                        ${queue.status !== "open" || activeToken || !waiting.length ? "disabled" : ""}>Call next</button>
                    <button class="button button-small button-secondary" type="button" data-action="complete"
                        data-id="${escapeHtml(queue.id)}" ${activeToken ? "" : "disabled"}>Mark complete</button>
                    <button class="button button-small button-secondary" type="button" data-action="toggle-status"
                        data-id="${escapeHtml(queue.id)}" data-status="${toggleStatus}" ${queue.status === "closed" ? "disabled" : ""}>${toggleLabel}</button>
                    ${queue.status !== "closed" ? `<button class="button button-small button-danger" type="button" data-action="close-queue" data-id="${escapeHtml(queue.id)}">Close</button>` : ""}
                </div>
            </article>
        `;
    }

    function signOut(showMessage = true) {
        sessionStorage.removeItem(SESSION_KEY);
        session = null;
        updateAccountNav();
        if (currentView === "dashboard") {
            renderBrowse();
        }
        if (showMessage) {
            showToast("You’ve signed out");
        }
    }

    async function handleAuthSubmit(form) {
        const values = Object.fromEntries(new FormData(form).entries());
        const endpoint = authMode === "register" ? "/auth/register" : "/auth/login";
        const data = await request(endpoint, { method: "POST", body: values });
        if (!data || typeof data.token !== "string" || !data.token || !data.user || typeof data.user !== "object") {
            throw new Error("The server returned an incomplete authentication response");
        }
        session = { token: data.token, user: data.user };
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
        updateAccountNav();
        showToast(data.message || `Welcome${data.user.name ? `, ${data.user.name}` : ""}!`);
        await renderDashboard();
    }

    async function handleCreateQueue(form) {
        const values = Object.fromEntries(new FormData(form).entries());
        await request("/queues", { method: "POST", body: values });
        showToast("Your queue is live");
        await renderDashboard();
    }

    async function handleJoinQueue(form) {
        const queueId = form.dataset.id;
        const values = Object.fromEntries(new FormData(form).entries());
        const data = await request(`/queues/${encodeURIComponent(queueId)}/join`, {
            method: "POST",
            body: values
        });
        joiningQueueId = "";
        await renderBrowse();
        showToast(`You’re in ${data.queue.name} — ticket #${data.token.number}`);
    }

    async function handleAction(button) {
        const action = button.dataset.action;
        const id = button.dataset.id;

        if (action === "browse" || action === "scroll-queues") {
            await renderBrowse();
            if (action === "scroll-queues") {
                document.getElementById("queues")?.scrollIntoView({ behavior: "smooth" });
            }
            return;
        }
        if (action === "dashboard") {
            await renderDashboard();
            return;
        }
        if (action === "login") {
            renderAuth("login");
            return;
        }
        if (action === "register") {
            renderAuth("register");
            return;
        }
        if (action === "logout") {
            signOut();
            return;
        }
        if (action === "join") {
            joiningQueueId = id;
            await loadPublicQueues();
            return;
        }
        if (action === "cancel-join") {
            joiningQueueId = "";
            await loadPublicQueues();
            return;
        }
        if (action === "refresh") {
            if (currentView === "dashboard") {
                await loadManagedQueues();
            } else {
                await loadPublicQueues();
            }
            return;
        }
        if (action === "call-next") {
            const data = await request(`/queues/${encodeURIComponent(id)}/next`, { method: "POST", body: {} });
            showToast(`Now serving ticket #${data.token.number}`);
            await loadManagedQueues();
            return;
        }
        if (action === "complete") {
            await request(`/queues/${encodeURIComponent(id)}/complete`, { method: "POST", body: {} });
            showToast("Visitor marked as complete");
            await loadManagedQueues();
            return;
        }
        if (action === "toggle-status" || action === "close-queue") {
            const status = action === "close-queue" ? "closed" : button.dataset.status;
            const confirmation = action === "close-queue"
                ? "Close this queue? Visitors will no longer be able to join."
                : "";
            if (confirmation && !window.confirm(confirmation)) {
                return;
            }
            await request(`/queues/${encodeURIComponent(id)}/status`, {
                method: "PATCH",
                body: { status }
            });
            showToast(status === "closed" ? "Queue closed" : `Queue ${status}`);
            await renderDashboard();
        }
    }

    document.addEventListener("click", async (event) => {
        const button = event.target.closest("[data-action]");
        if (!button) {
            return;
        }
        event.preventDefault();
        try {
            await handleAction(button);
        } catch (error) {
            showToast(error.message, true);
        }
    });

    app.addEventListener("submit", async (event) => {
        const form = event.target;
        if (!form.matches("form")) {
            return;
        }
        event.preventDefault();
        const submitButton = form.querySelector('button[type="submit"]');
        if (submitButton) {
            submitButton.disabled = true;
        }
        try {
            if (form.id === "auth-form") {
                await handleAuthSubmit(form);
            } else if (form.id === "create-queue-form") {
                await handleCreateQueue(form);
            } else if (form.dataset.form === "join") {
                await handleJoinQueue(form);
            }
        } catch (error) {
            showToast(error.message, true);
            if (submitButton) {
                submitButton.disabled = false;
            }
        }
    });

    if (socket) {
        socket.on("queue:update", () => {
            if (currentView === "browse") {
                loadPublicQueues();
            } else if (currentView === "dashboard") {
                loadManagedQueues();
            }
        });
        socket.on("queues:update", () => {
            if (currentView === "browse") {
                loadPublicQueues();
            }
        });
    }

    updateAccountNav();
    if (session) {
        renderDashboard();
    } else {
        renderBrowse();
    }

    if ("serviceWorker" in navigator) {
        navigator.serviceWorker.register("/service-worker.js")
            .catch((error) => console.error("Service worker registration failed:", error));
    }
})();
