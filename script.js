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


/* ===== Bluetooth UART ===== */
const UART_SERVICE = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
const UART_TX = "6e400002-b5a3-f393-e0a9-e50e24dcca9e";
const ALT_SERVICE = "0000ffe0-0000-1000-8000-00805f9b34fb";
const ALT_CHARACTERISTIC = "0000ffe1-0000-1000-8000-00805f9b34fb";
let device=null, rxChar=null;


function setStatus(on){
  $("dot").classList.toggle("on", on);
  $("statusTxt").textContent = on ? "Connected" : "Disconnected";
  $("btnBT").textContent = on ? "Disconnect Bluetooth" : "Connect Bluetooth";
  document.querySelectorAll(".dpad button").forEach(button => { button.disabled = !on; });
  $("btnStop").disabled = !on;
}
function setBluetoothError(message=""){
  $("btErr").textContent = message;
}
async function connectBT(){
  if(!navigator.bluetooth){
    setBluetoothError("Browser ini tidak mendukung Web Bluetooth. Gunakan Chrome/Edge melalui HTTPS atau localhost.");
    return;
  }
  $("btnBT").disabled = true;
  setBluetoothError();
  try{
    device = await navigator.bluetooth.requestDevice({
      acceptAllDevices:true,
      optionalServices:[UART_SERVICE, ALT_SERVICE]
    });
    device.addEventListener("gattserverdisconnected", handleDisconnect);
    const server = await device.gatt.connect();
    try{
      const service = await server.getPrimaryService(UART_SERVICE);
      const characteristics = await service.getCharacteristics();
      rxChar = characteristics.find(characteristic =>
        characteristic.properties.write || characteristic.properties.writeWithoutResponse
      );
      if(!rxChar) rxChar = await service.getCharacteristic(UART_TX);
    }catch(error){
      const service = await server.getPrimaryService(ALT_SERVICE);
      rxChar = await service.getCharacteristic(ALT_CHARACTERISTIC);
    }
    setStatus(true);
  }catch(err){
    console.error("Bluetooth connection failed:", err);
    rxChar = null;
    device = null;
    setStatus(false);
    if(err.name !== "NotFoundError"){
      setBluetoothError(Koneksi Bluetooth gagal: ${err.message || "periksa perangkat dan coba lagi."});
    }
  }finally{
    $("btnBT").disabled = false;
  }
}
function handleDisconnect(){
  rxChar = null;
  device = null;
  setStatus(false);
  releaseControls();
  setBluetoothError("Koneksi Bluetooth terputus. Sambungkan kembali sebelum menggerakkan robot.");
}
function disconnectBT(){
  if(device && device.gatt.connected) device.gatt.disconnect();
  rxChar=null;
  device=null;
  setStatus(false);
  releaseControls();
  setBluetoothError();
}
$("btnBT").addEventListener("click", ()=>{
  if(device && device.gatt.connected) disconnectBT();
  else connectBT();
});


let queue = Promise.resolve();
function send(command){
  if(!rxChar) return false;
  const characteristic = rxChar;
  const data = new TextEncoder().encode(command+"\n");
  queue = queue.then(()=>{
    if(characteristic.properties.write && characteristic.writeValueWithResponse){
      return characteristic.writeValueWithResponse(data);
    }
    if(characteristic.properties.writeWithoutResponse && characteristic.writeValueWithoutResponse){
      return characteristic.writeValueWithoutResponse(data);
    }
    if(characteristic.properties.write){
      return characteristic.writeValue(data);
    }
    throw new Error("Karakteristik UART tidak mendukung penulisan.");
  }).catch(err=>{
    console.error("Bluetooth command failed:", err);
    setBluetoothError(Perintah gagal dikirim: ${err.message || "koneksi Bluetooth terputus."});
  });
  return true;
}


/* ===== Controls ===== */
const COMMANDS={F:"DOWN",B:"UP",L:"LEFT",R:"RIGHT",S:"STOP"};
const NAMES={F:"Maju",B:"Mundur",L:"Kiri",R:"Kanan",S:"Stop"};
const ROT={F:"rotate(0)",B:"rotate(180deg)",L:"rotate(-90deg)",R:"rotate(90deg)",S:null};
function drive(cmd){
  if(!send(COMMANDS[cmd])) return;
  $("cmdTxt").textContent = cmd==="S" ? "Idle" : "Bergerak: "+NAMES[cmd];
  if(ROT[cmd]) $("truck").style.transform = ROT[cmd];
}
document.querySelectorAll(".dpad button").forEach(button=>{
  const cmd=button.dataset.cmd;
  button.addEventListener("pointerdown", event=>{
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    button.classList.add("active");
    drive(cmd);
  });
  const stop=()=>{
    button.classList.remove("active");
    drive("S");
  };
  button.addEventListener("pointerup", stop);
  button.addEventListener("pointercancel", stop);
  button.addEventListener("lostpointercapture", stop);
});
$("btnStop").addEventListener("click", ()=>drive("S"));


/* Keyboard */
const MOVEMENT_KEYS={
  ArrowUp:"F",KeyW:"F",
  ArrowDown:"B",KeyS:"B",
  ArrowLeft:"L",KeyA:"L",
  ArrowRight:"R",KeyD:"R"
};
const heldKeys=[];
function releaseControls(){
  heldKeys.length=0;
  document.querySelectorAll(".dpad button").forEach(button=>button.classList.remove("active"));
  if(rxChar) drive("S");
}
addEventListener("keydown", event=>{
  if($("app").classList.contains("hidden") || event.target.tagName==="INPUT") return;
  if(event.code==="Space" || event.code==="KeyX"){
    event.preventDefault();
    heldKeys.length=0;
    drive("S");
    return;
  }
  if(event.repeat) return;
  if(event.code==="KeyG"){
    send("GRIP");
    return;
  }
  if(event.code==="KeyO" || event.code==="KeyR"){
    send("Release");
    return;
  }
  const cmd=MOVEMENT_KEYS[event.code];
  if(!cmd || !rxChar) return;
  event.preventDefault();
  heldKeys.push(event.code);
  const button=document.querySelector(.dpad button[data-cmd="${cmd}"]);
  if(button) button.classList.add("active");
  drive(cmd);
});
addEventListener("keyup", event=>{
  const cmd=MOVEMENT_KEYS[event.code];
  if(!cmd) return;
  const index=heldKeys.lastIndexOf(event.code);
  if(index<0) return;
  heldKeys.splice(index,1);
  const button=document.querySelector(.dpad button[data-cmd="${cmd}"]);
  if(button) button.classList.remove("active");
  if(heldKeys.length) drive(MOVEMENT_KEYS[heldKeys[heldKeys.length-1]]);
  else drive("S");
});
addEventListener("blur", releaseControls);
document.addEventListener("visibilitychange", ()=>{ if(document.hidden) releaseControls(); });
