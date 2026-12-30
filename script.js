const $ = (selector) => document.querySelector(selector);
const form = $("#chatForm");
const input = $("#promptInput");
const sendBtn = $("#sendBtn");
const messagesEl = $("#messages");
const welcome = $("#welcome");
const historyList = $("#historyList");
const chatArea = $("#chatArea");
const toastEl = $("#toast");

let chats = loadChats();
let currentId = null;
let busy = false;

function loadChats() {
  try {
    const saved = JSON.parse(localStorage.getItem("thrilok_chats") || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch { return []; }
}
function saveChats() {
  try { localStorage.setItem("thrilok_chats", JSON.stringify(chats.slice(0, 40))); }
  catch { showToast("Browser storage is full. Older chats may not save."); }
}
function makeId() { return `${Date.now()}-${Math.random().toString(36).slice(2,8)}`; }
function activeChat() { return chats.find(chat => chat.id === currentId); }
function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toastEl.classList.remove("show"), 2600);
}
function escapeHTML(value) {
  return value.replace(/[&<>"']/g, ch => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[ch]);
}
function formatText(text) {
  // Escape first; then add a small, safe subset of Markdown formatting.
  let html = escapeHTML(text);
  html = html.replace(/```([\s\S]*?)```/g, (_, code) => `<pre><code>${code.trim()}</code></pre>`);
  html = html.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*(.*?)\*/g, "<em>$1</em>");
  return html.split(/\n{2,}/).map(part => part.startsWith("<pre>") ? part : `<p>${part.replace(/\n/g,"<br>")}</p>`).join("");
}
function renderHistory() {
  historyList.innerHTML = "";
  chats.forEach(chat => {
    const button = document.createElement("button");
    button.className = `history-item ${chat.id === currentId ? "active" : ""}`;
    button.textContent = chat.title || "New conversation";
    button.title = chat.title || "New conversation";
    button.addEventListener("click", () => openChat(chat.id));
    historyList.appendChild(button);
  });
}
function renderMessages() {
  const chat = activeChat();
  messagesEl.innerHTML = "";
  welcome.hidden = Boolean(chat?.messages?.length);
  if (!chat) return;
  chat.messages.forEach((message, index) => {
    if (message.role === "system") return;
    const wrapper = document.createElement("article");
    wrapper.className = `message ${message.role === "user" ? "user" : "assistant"}`;
    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = message.role === "user" ? "Y" : "T";
    const body = document.createElement("div");
    body.className = "message-body";
    const content = document.createElement("div");
    content.className = "message-content";
    content.innerHTML = formatText(message.content || "");
    body.appendChild(content);
    if (message.role === "assistant") {
      const actions = document.createElement("div");
      actions.className = "message-actions";
      const copy = document.createElement("button");
      copy.textContent = "Copy";
      copy.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(message.content); showToast("Copied to clipboard"); }
        catch { showToast("Could not copy this response"); }
      });
      actions.appendChild(copy);
      body.appendChild(actions);
    }
    wrapper.append(avatar, body);
    messagesEl.appendChild(wrapper);
  });
  chatArea.scrollTop = chatArea.scrollHeight;
}
function createChat() {
  const chat = { id: makeId(), title: "New conversation", messages: [], updatedAt: Date.now() };
  chats.unshift(chat);
  currentId = chat.id;
  saveChats();
  renderHistory();
  renderMessages();
  input.focus();
  closeSidebar();
}
function openChat(id) {
  currentId = id;
  renderHistory();
  renderMessages();
  closeSidebar();
}
function closeSidebar() {
  $("#sidebar").classList.remove("open");
  $("#backdrop").classList.remove("show");
}
function addMessage(role, content) {
  const chat = activeChat();
  if (!chat) return;
  chat.messages.push({ role, content });
  chat.updatedAt = Date.now();
  if (role === "user" && chat.messages.filter(m => m.role === "user").length === 1) {
    chat.title = content.trim().slice(0, 34) || "New conversation";
  }
  saveChats();
  renderHistory();
  renderMessages();
}
function showTyping() {
  const wrapper = document.createElement("article");
  wrapper.className = "message assistant";
  wrapper.id = "typingIndicator";
  wrapper.innerHTML = '<div class="message-avatar">T</div><div class="message-body"><div class="typing"><span></span><span></span><span></span></div></div>';
  messagesEl.appendChild(wrapper);
  chatArea.scrollTop = chatArea.scrollHeight;
}
async function sendMessage(text) {
  const clean = text.trim();
  if (!clean || busy) return;
  if (!activeChat()) createChat();
  addMessage("user", clean);
  input.value = "";
  resizeInput();
  busy = true;
  sendBtn.disabled = true;
  showTyping();

  try {
    const chat = activeChat();
    const history = chat.messages.slice(-24).map(({ role, content }) => ({ role, content }));
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: history })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
    if (typeof data.answer !== "string" || !data.answer.trim()) throw new Error("The AI returned an empty answer.");
    $("#typingIndicator")?.remove();
    addMessage("assistant", data.answer);
  } catch (error) {
    $("#typingIndicator")?.remove();
    addMessage("assistant", `Sorry, I couldn't complete that request.\n\n**Error:** ${error.message}\n\nCheck that your API key is configured in Vercel and that the deployment has been redeployed.`);
  } finally {
    busy = false;
    sendBtn.disabled = false;
    input.focus();
  }
}
function resizeInput() {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 150)}px`;
}
form.addEventListener("submit", event => {
  event.preventDefault();
  sendMessage(input.value);
});
input.addEventListener("input", resizeInput);
input.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});
$("#newChat").addEventListener("click", createChat);
$("#clearChat").addEventListener("click", createChat);
$("#openSidebar").addEventListener("click", () => {
  $("#sidebar").classList.add("open");
  $("#backdrop").classList.add("show");
});
$("#closeSidebar").addEventListener("click", closeSidebar);
$("#backdrop").addEventListener("click", closeSidebar);
document.querySelectorAll(".suggestion").forEach(button => {
  button.addEventListener("click", () => sendMessage(button.dataset.prompt || ""));
});
document.addEventListener("keydown", event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    createChat();
  }
});
renderHistory();
renderMessages();
