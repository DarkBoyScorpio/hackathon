// ====================
// MAP
// ====================

const map = L.map("map", {
    zoomControl: false
}).setView([10.7769, 106.7009], 12);

// ====================
// BASE LAYERS
// ====================

const streetLayer = L.tileLayer(
    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    { attribution: "&copy; OpenStreetMap" }
).addTo(map);

const satelliteLayer = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    { attribution: "&copy; Esri" }
);


L.control.layers(
    {
        "🗺️ Street": streetLayer,
        "🛰️ Satellite": satelliteLayer
    },
    null,
    { position: "bottomright", collapsed: false }
).addTo(map);

L.control.zoom({
    position: "bottomright"
}).addTo(map);

const LocateControl = L.Control.extend({
    options: {
        position: "bottomright"
    },

    onAdd: function () {

        const container = L.DomUtil.create(
            "div",
            "leaflet-control-locate"
        );

        container.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2">
          <circle cx="12" cy="12" r="8"/>
          <circle cx="12" cy="12" r="2"/>
        </svg>
        `;

        L.DomEvent.disableClickPropagation(container);

        container.addEventListener("click", () => {

            const btn = container;

            btn.classList.add("locating");

            navigator.geolocation.getCurrentPosition(
                (pos) => {

                    btn.classList.remove("locating");

                    const lat = pos.coords.latitude;
                    const lon = pos.coords.longitude;
                    const acc = pos.coords.accuracy;

                    map.setView([lat, lon], 16);

                    L.circleMarker([lat, lon], {
                        radius: 7,
                        color: "#1a73e8",
                        fillColor: "#1a73e8",
                        fillOpacity: 1
                    }).addTo(map);

                    L.circle([lat, lon], {
                        radius: acc,
                        color: "#1a73e8",
                        fillOpacity: 0.1
                    }).addTo(map);

                },
                (err) => {
                    btn.classList.remove("locating");
                    alert("Cannot get location");
                },
                {
                    enableHighAccuracy: false,
                    timeout: 10000,
                    maximumAge: 30000
                }
            );
        });
        return container;
    }
});

map.addControl(new LocateControl());

// ====================
// ICON
// ====================

const schoolIcon = L.icon({
    iconUrl: "https://cdn-icons-png.flaticon.com/512/3976/3976625.png",
    iconSize: [24, 24],
    iconAnchor: [12, 24],
    className: "school-marker"
});

// ====================
// STATE
// ====================

const schoolLayer = L.layerGroup().addTo(map);

let markers = [];
let selectedMarker = null;

// ====================
// TOGGLE
// ====================

const toggleBtn = document.getElementById("toggleSchools");
const toggleIcon = document.getElementById("toggleIcon");
const toggleText = document.getElementById("toggleText");

const eyeOn = `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22"
fill="none" viewBox="0 0 24 24" stroke="black" stroke-width="2">
<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/>
<circle cx="12" cy="12" r="3"/>
</svg>`;

const eyeOff = `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22"
fill="none" viewBox="0 0 24 24" stroke="black" stroke-width="2">
<path d="M17.94 17.94A11 11 0 0 1 12 20C5 20 1 12 1 12a21.7 21.7 0 0 1 5-6"/>
<path d="M9.9 4.24A11 11 0 0 1 12 4c7 0 11 8 11 8a21.7 21.7 0 0 1-4.2 5.2"/>
<line x1="1" y1="1" x2="23" y2="23"/>
</svg>`;

toggleIcon.innerHTML = eyeOn;
toggleText.innerText = "Hide icon";

let schoolsVisible = true;
let miniMap = null;
let miniMarker = null;

// ====================
// LOAD DATA
// ====================

fetch("./schools.json")
.then(res => res.json())
.then(data => {

    data.forEach(school => {

        const marker = L.marker([school.lat, school.lon], {
            icon: schoolIcon
        });

        marker.schoolName = (school.name || "").toLowerCase();
        marker.schoolData = school;

        marker.addTo(schoolLayer);

        marker.on("click", () => {

            // reset old
            if (selectedMarker) {
                const prevEl = selectedMarker.getElement();
                if (prevEl) prevEl.classList.remove("selected");
            }

            selectedMarker = marker;

            const el = marker.getElement();

            if (el) {
                el.classList.remove("selected");
                void el.offsetWidth;
                el.classList.add("selected");
            }

            // UI panel
            const panel = document.getElementById("infoPanel");
            panel.classList.add("show");

            const s = school;

            document.getElementById("infoName").innerText = s.name || "Unknown";
            document.getElementById("infoAddress").innerText = s.address || s.street || "No info";
            document.getElementById("infoDistrict").innerText = s.district || "No info";
            document.getElementById("infoWebsite").innerText = s.website || "No info";
            document.getElementById("infoPhone").innerText = s.phone || "No info";
            document.getElementById("infoDesc").innerText = s.description || "No info";

            map.setView([s.lat, s.lon], 16);

            // bounce effect
            setTimeout(() => {
                const el = marker.getElement();
                if (el) {
                    el.classList.remove("bounce-marker");
                    void el.offsetWidth;
                    el.classList.add("bounce-marker");
                }
            }, 50);
        });

        markers.push(marker);
    });
});

// ====================
// SEARCH
// ====================

const clearSearch = document.getElementById("clearSearch");
const searchResults = document.getElementById("searchResults");

searchInput.addEventListener("input", (e) => {
    const keyword = e.target.value.trim().toLowerCase();

    clearSearch.style.display = keyword.length ? "block" : "none";

    if (!keyword) {
        searchResults.style.display = "none";
        searchResults.innerHTML = "";
        return;
    }

    const results = markers
        .map(m => {
            const name = m.schoolName;

            let score = 0;

            if (name === keyword) score += 100;
            else if (name.startsWith(keyword)) score += 80;
            else if (name.includes(keyword)) score += 50;

            return { marker: m, score };
        })
        .filter(r => r.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 5);

    // render dropdown
    searchResults.innerHTML = "";

    if (results.length === 0) {
        searchResults.style.display = "none";
        return;
    }

    results.forEach(r => {
        const div = document.createElement("div");
        div.className = "result-item";

        div.innerText = r.marker.schoolData.name;

        div.addEventListener("click", () => {
            const m = r.marker;

            map.setView(m.getLatLng(), 16);
            m.fire("click");

            searchResults.style.display = "none";
            searchInput.value = m.schoolData.name;
        });

        searchResults.appendChild(div);
    });

    searchResults.style.display = "block";
});

document.addEventListener("click", (e) => {
    const box = document.getElementById("searchBox");

    if (!box.contains(e.target)) {
        searchResults.style.display = "none";
    }
});

searchInput.addEventListener("keydown", e => {

    if (e.key !== "Enter") return;

    const keyword = searchInput.value.toLowerCase();

    const school = markers.find(
        m => m.schoolName.includes(keyword)
    );

    if (school) {
        map.setView(school.getLatLng(), 16);
        school.fire("click");
    }
});

clearSearch.addEventListener("click", () => {

    searchInput.value = "";
    clearSearch.style.display = "none";

    markers.forEach(marker => {
        schoolLayer.addLayer(marker);
    });

    searchInput.focus();
});

// ====================
// TOGGLE MARKERS
// ====================

toggleBtn.addEventListener("click", () => {

    if (schoolsVisible) {
        map.removeLayer(schoolLayer);
        toggleIcon.innerHTML = eyeOff;
        toggleText.innerText = "Show icon";
    } else {
        map.addLayer(schoolLayer);
        toggleIcon.innerHTML = eyeOn;
        toggleText.innerText = "Hide icon";
    }

    schoolsVisible = !schoolsVisible;
});

// ====================
// CLOSE PANEL FUNCTION
// ====================

function closePanel() {

    document.getElementById("infoPanel")
        .classList.remove("show");

    if (selectedMarker) {
        const el = selectedMarker.getElement();
        if (el) el.classList.remove("selected");
        selectedMarker = null;
    }
}

// click map to close (IMPORTANT FIX)
map.on("click", (e) => {

    const target = e.originalEvent?.target;

    if (target && target.closest(".leaflet-marker-icon")) return;

    closePanel();
});

// ESC key
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        closePanel();
        map.panBy([-150, 0]); // optional UI shift
    }
});