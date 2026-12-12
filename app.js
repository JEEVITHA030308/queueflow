
const API_URL = "https://queueflow-8twf.onrender.com";

// Switch between Login and Register
function showLogin() {
    document.getElementById("loginForm").classList.remove("hidden");
    document.getElementById("registerForm").classList.add("hidden");

    document.getElementById("loginTab").classList.add("active");
    document.getElementById("registerTab").classList.remove("active");

    document.getElementById("message").textContent = "";
}

function showRegister() {
    document.getElementById("registerForm").classList.remove("hidden");
    document.getElementById("loginForm").classList.add("hidden");

    document.getElementById("registerTab").classList.add("active");
    document.getElementById("loginTab").classList.remove("active");

    document.getElementById("message").textContent = "";
}

// Display messages
function showMessage(message, success = false) {
    const messageElement = document.getElementById("message");

    messageElement.textContent = message;
    messageElement.style.color = success ? "green" : "red";
}

// User Registration
document.getElementById("registerForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const userData = {
        name: document.getElementById("registerName").value.trim(),
        email: document.getElementById("registerEmail").value.trim(),
        phone: document.getElementById("registerPhone").value.trim(),
        password: document.getElementById("registerPassword").value
    };

    try {
        showMessage("Creating your account...", true);

        const response = await fetch(`${API_URL}/api/auth/register`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(userData)
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Registration failed");
        }

        localStorage.setItem("queueflowToken", data.token);
        localStorage.setItem("queueflowUser", JSON.stringify(data.user));

        showMessage("Registration successful! You can now log in.", true);

        document.getElementById("registerForm").reset();

    } catch (error) {
        showMessage(error.message);
    }
});

// User Login
document.getElementById("loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const loginData = {
        email: document.getElementById("loginEmail").value.trim(),
        password: document.getElementById("loginPassword").value
    };

    try {
        showMessage("Logging in...", true);

        const response = await fetch(`${API_URL}/api/auth/login`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(loginData)
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Login failed");
        }

        localStorage.setItem("queueflowToken", data.token);
        localStorage.setItem("queueflowUser", JSON.stringify(data.user));

        showMessage("Login successful! Welcome to QueueFlow.", true);

        console.log("Logged in user:", data.user);

    } catch (error) {
        showMessage(error.message);
    }
});
