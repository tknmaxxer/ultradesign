const form = document.querySelector("#ratings");
const submit = form.querySelector("button[type=submit]");
const status = form.querySelector("[role=status]");
const controls = [...form.querySelectorAll("input[type=radio]")];
const count = form.querySelector("#rated-count");
let saved = false;

function updateCount() {
  if (count) count.value = `${controls.filter(input => input.checked).length}/${new Set(controls.map(input => input.name)).size}`;
}

function showReceipt(receipt) {
  saved = true;
  for (const input of controls) {
    input.checked = receipt.ratings[input.name] === Number(input.value);
    input.disabled = true;
  }
  submit.disabled = true;
  status.textContent = "저장됨";
  updateCount();
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  const ratings = Object.fromEntries([...new FormData(form)].map(([id, score]) => [id, Number(score)]));
  submit.disabled = true;
  status.textContent = "저장 중…";
  try {
    const response = await fetch("ratings", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(ratings),
    });
    if (!response.ok) {
      status.textContent = response.status === 409 ? "이 보드는 더 이상 제출할 수 없거나 이미 저장됐습니다." : "저장하지 못했습니다. 다시 시도해 주세요.";
      return;
    }
    showReceipt(await response.json());
  } catch {
    status.textContent = "로컬 연결이 끊겼습니다. 보드를 다시 열어 주세요.";
  } finally {
    submit.disabled = saved || !controls.some(input => input.checked);
  }
});

form.addEventListener("change", () => {
  if (!saved) {
    submit.disabled = !controls.some(input => input.checked);
    updateCount();
  }
});

updateCount();
try {
  const response = await fetch("ratings");
  if (!response.ok) throw new Error("Board unavailable");
  const receipt = await response.json();
  if (receipt) showReceipt(receipt);
} catch {
  status.textContent = "제출하려면 로컬 제출 주소로 이 보드를 열어 주세요.";
}
