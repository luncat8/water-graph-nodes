// owns: $, boot tail only
// edit for: boot wiring
const $ = (id) => document.getElementById(id);
function boot() {
	if (typeof document === "undefined") return;
	initRender();
	initUi();
	initInput();
	loadScene("A");
	startLoop();
}
boot();
if (typeof module !== "undefined") module.exports = { $, boot };
