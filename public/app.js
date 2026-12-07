const form = document.getElementById("invite-form");
const input = document.getElementById("invite-code");
const resultBox = document.getElementById("result");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const code = input.value.trim();
  resultBox.textContent = "Checking...";

  try {
    const response = await fetch(`/invite?code=${encodeURIComponent(code)}`);
    const data = await response.json();
    resultBox.textContent = JSON.stringify(data, null, 2);
  } catch (err) {
    resultBox.textContent = JSON.stringify({ error: err.message }, null, 2);
  }
});
