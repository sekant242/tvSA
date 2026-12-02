/******************************************************************************/
//tvSA backdrop plugin for Media Station X
//Shows a random TMDb backdrop behind a transparent content page and returns a
//readable text for the page footer (visible when no item is focused).
//Data (committed via interaction:load / interaction:commit):
//  { backdrop: false }  -> pause
//  { backdrop: "none" } -> clear
//  { backdrop: <url> }  -> pinned slide, ignored by the random timer
//  { backdrop: "auto" } -> resume random rotation
/******************************************************************************/
function getParam(name) {
    var query = window.location.search.replace(/^\?/, "").split("&");
    var i, pair, key, value;
    for (i = 0; i < query.length; i++) {
        pair = query[i].split("=");
        try {
            key = decodeURIComponent((pair.shift() || "").replace(/\+/g, " "));
            value = decodeURIComponent(pair.join("=").replace(/\+/g, " "));
        } catch (e) {
            continue;
        }
        if (key === name) return value;
    }
    return "";
}

var verbose = getParam("debug") == "1";
var SLIDES_URL = getParam("slides") || "https://sekant242.github.io/tvSA/msx/assets/slides.json";
var INTERVAL = 30 * 1000;

var frame = document.getElementById("frame");
var stage = document.getElementById("backdrop");
var stage2 = document.getElementById("backdrop2");
var front = stage;
var slides = [];
var current = -1;
var timer = null;
var text = "";
var paused = true;

function log(message) {
    if (verbose && window.console) console.log("[tvSA]", message);
}

var shade = document.getElementById("shade");
var label = document.getElementById("label");

function fill(url, headline) {
    var back = front === stage ? stage2 : stage;
    back.style.backgroundImage = url ? "url('" + url + "')" : "none";
    back.style.opacity = url ? "1" : "0";
    front.style.opacity = "0";
    front = back;
    shade.style.opacity = url ? "1" : "0";
    if (label) {
        label.textContent = headline || "";
        label.style.opacity = url && headline ? "1" : "0";
    }
}

function pickRandom() {
    if (slides.length < 2) return 0;
    var i = current;
    while (i === current) i = Math.floor(Math.random() * slides.length);
    return i;
}

function show(index) {
    if (!slides.length) return;
    current = index;
    var slide = slides[index];
    fill(slide.image, slide.headline || "");
}

function tick() {
    if (paused || !slides.length) return;
    show(pickRandom());
}

function resetTimer() {
    if (timer) window.clearInterval(timer);
    timer = window.setInterval(tick, INTERVAL);
}

/* Immersive mode: keep the label inside the visible 16:9 frame. MSX exposes
   the current frame through TVXSettings (see the official content-controller). */
function layout() {
    if (!window.TVXSettings || !frame) return;
    var w = TVXSettings.SCREEN_WIDTH || 1280;
    var h = TVXSettings.SCREEN_HEIGHT || 720;
    var zoom = TVXSettings.ZOOM_FACTOR || 1;
    frame.style.width = w + "px";
    frame.style.height = h + "px";
    frame.style.marginLeft = -Math.floor(w / 2) + "px";
    frame.style.marginTop = -Math.floor(h / 2) + "px";
    frame.style.transform = zoom != 1 ? "scale(" + zoom + ")" : "";
}

function textFor() {
    if (slides.length) {
        return "{col:msx-white-soft}Фон: {col:msx-white}" + slides.length + " кадров TMDb{col}"
            + "{br}Выберите плитку — описание появится здесь.";
    }
    return "{col:msx-white-soft}Используйте стрелки пульта, затем OK.{col}";
}

function TvsHandler() {
    this.init = function () {
        log("init");
        layout();
    };

    this.ready = function () {
        log("ready");
        layout();
        // Load the slideshow data once; failures are silent (the page still works).
        if (window.TVXDataService) {
            var dataService = new TVXDataService();
            dataService.loadData("tvsa:slides", SLIDES_URL, {
                success: function (entry) {
                    var data = entry && entry.data ? entry.data : entry;
                    slides = (data && data.slides) ? data.slides : [];
                    log("slides: " + slides.length);
                    if (slides.length) show(Math.floor(Math.random() * slides.length));
                },
                error: function (message) {
                    log("slides error: " + message);
                }
            });
        }
    };

    this.handleEvent = function (data) {
        if (!data) return;
        if (data.event == "app:suspend") paused = true;
        if (data.event == "app:resume") {
            paused = false;
            resetTimer();
        }
        if (data.event == "app:resize" || data.event == "settings:immersive_mode") layout();
    };

    this.handleData = function (data) {
        var d = (data && data.data) ? data.data : data || {};
        log("data: " + JSON.stringify(d));
        if (d.backdrop === false) {
            paused = true;
        } else if (d.backdrop === "none") {
            fill("", "");
            paused = true;
        } else if (d.backdrop === "auto" || d.backdrop === true) {
            paused = false;
            resetTimer();
        } else if (typeof d.backdrop === "string" && d.backdrop != "auto") {
            fill(d.backdrop, d.headline || "");
        }
    };

    this.handleRequest = function (dataId, data, callback) {
        log("request: " + dataId);
        if (dataId == "init") {
            paused = false;
            resetTimer();
            callback({
                "type": "list",
                "headline": "{col:msx-white}tvSA",
                "footer": {
                    "important": true,
                    "items": [{
                        "id": "text", "type": "space",
                        "layout": "0,0,12,2", "headline": "", "text": textFor()
                    }]
                }
            });
        } else if (dataId == "text") {
            callback({ "text": textFor() });
        } else {
            callback(null);
        }
    };

    this.onError = function (message, error) {
        log("error: " + message + " " + error);
    };
}

TVXPluginTools.onReady(function () {
    TVXInteractionPlugin.setupHandler(new TvsHandler());
    TVXInteractionPlugin.init();
});
