/* ===== Auth: username & password bebas (asal tidak kosong) ===== */
const $ = id => document.getElementById(id);


function showApp(on){
  $("login").classList.toggle("hidden", on);
  $("app").classList.toggle("hidden", !on);
}
$("loginForm").addEventListener("submit", e=>{
  e.preventDefault();
  const u=$("user").value.trim(), p=$("pass").value;
  if(u && p){
    try{sessionStorage.setItem("auth","1")}catch(_){}
    $("loginErr").textContent=""; showApp(true);
  } else $("loginErr").textContent="Isi username dan password.";
});
$("btnOut").addEventListener("click", ()=>{
  disconnectBT();
  try{sessionStorage.removeItem("auth")}catch(_){}
  $("pass").value=""; showApp(false);
});
try{ if(sessionStorage.getItem("auth")==="1") showApp(true); }catch(_){}


/* ===== Bluetooth (micro:bit UART) ===== */
const UART_SERVICE = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
const UART_RX      = "6e400002-b5a3-f393-e0a9-e50e24dcca9e"; // web -> micro:bit
let device=null, rxChar=null;


function setStatus(on){
  $("dot").classList.toggle("on", on);
  $("statusTxt").textContent = on ? "Connected" : "Disconnected";
  $("btnBT").textContent = on ? "Disconnect Bluetooth" : "Connect Bluetooth";
}
async function connectBT(){
  if(!navigator.bluetooth){ alert("Browser ini tidak mendukung Web Bluetooth. Gunakan Chrome/Edge (HTTPS atau localhost)."); return; }
  try{
    device = await navigator.bluetooth.requestDevice({
      filters:[{namePrefix:"BBC micro:bit"}],
      optionalServices:[UART_SERVICE]
    });
    device.addEventListener("gattserverdisconnected", ()=>{ rxChar=null; setStatus(false); });
    const server = await device.gatt.connect();
    const svc = await server.getPrimaryService(UART_SERVICE);
    rxChar = await svc.getCharacteristic(UART_RX);
    setStatus(true);
  }catch(err){ console.error(err); setStatus(false); }
}
function disconnectBT(){
  if(device && device.gatt.connected) device.gatt.disconnect();
  rxChar=null; setStatus(false);
}
$("btnBT").addEventListener("click", ()=> (device && device.gatt.connected) ? disconnectBT() : connectBT());


let queue = Promise.resolve();
function send(cmd){
  if(!rxChar) return;
  const data = new TextEncoder().encode(cmd+"\n");
  queue = queue.then(()=>rxChar.writeValueWithoutResponse(data)).catch(console.error);
}


/* ===== Controls ===== */
const NAMES={F:"Maju",B:"Mundur",L:"Kiri",R:"Kanan",S:"Stop"};
const ROT={F:"rotate(0)",B:"rotate(180deg)",L:"rotate(-90deg)",R:"rotate(90deg)",S:null};
function drive(cmd){
  send(cmd);
  $("cmdTxt").textContent = cmd==="S" ? "Idle" : "Bergerak: "+NAMES[cmd];
  if(ROT[cmd]) $("truck").style.transform = ROT[cmd];
}
document.querySelectorAll(".dpad button").forEach(b=>{
  const c=b.dataset.cmd;
  b.addEventListener("pointerdown", e=>{ e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add("active"); drive(c); });
  const up=()=>{ b.classList.remove("active"); drive("S"); };
  b.addEventListener("pointerup", up);
  b.addEventListener("pointercancel", up);
});
$("btnStop").addEventListener("click", ()=>drive("S"));


/* Keyboard */
const KEYS={ArrowUp:"F",ArrowDown:"B",ArrowLeft:"L",ArrowRight:"R"};
const held=new Set();
addEventListener("keydown", e=>{
  if($("app").classList.contains("hidden")) return;
  if(e.code==="Space"){ e.preventDefault(); held.clear(); drive("S"); return; }
  const c=KEYS[e.key]; if(!c||e.repeat) return;
  e.preventDefault(); held.add(e.key); drive(c);
});
addEventListener("keyup", e=>{
  if(!KEYS[e.key]) return;
  held.delete(e.key); drive("S");
});
