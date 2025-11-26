import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs, doc, setDoc, query, where, orderBy } from "firebase/firestore";

// 1. Firebase Config
const firebaseConfig = {
  apiKey: "AIzaSyCj9Dg-IUMdEDe3FHG9YA5NkfCB4OWQV-4",
  authDomain: "japantry-c8d7c.firebaseapp.com",
  projectId: "japantry-c8d7c",
  storageBucket: "japantry-c8d7c.firebasestorage.app",
  messagingSenderId: "491623119690",
  appId: "1:491623119690:web:d3bec4807cb88c093c9fb3",
  measurementId: "G-3R1E3KMG7W"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// State
let selectedDate = "2024-11-29";
const dateList = [
    { date: "2024-11-29", label: "Day 1", full: "11/29 (五)" },
    { date: "2024-11-30", label: "Day 2", full: "11/30 (六)" },
    { date: "2024-12-01", label: "Day 3", full: "12/1 (日)" },
    { date: "2024-12-02", label: "Day 4", full: "12/2 (一)" },
    { date: "2024-12-03", label: "Day 5", full: "12/3 (二)" },
    { date: "2024-12-04", label: "Day 6", full: "12/4 (三)" },
    { date: "2024-12-05", label: "Day 7", full: "12/5 (四)" },
    { date: "2024-12-06", label: "Day 8", full: "12/6 (五)" },
];

// DOM Elements
const timelineContainer = document.getElementById('timeline-container');
const dateScrollContainer = document.getElementById('date-scroll-container');
const seedBtn = document.getElementById('seed-btn');

// --- 資料處理核心邏輯 ---

// 1. Weather Fetcher (使用 Open-Meteo 免費 API)
async function updateWeather(lat, lon, locationName) {
    const card = document.getElementById('weather-card');
    const locSpan = document.getElementById('weather-loc');
    const tempH2 = document.getElementById('weather-temp');
    const descP = document.getElementById('weather-desc');
    
    if(!lat || !lon) {
        card.classList.add('hidden');
        return;
    }

    card.classList.remove('hidden');
    locSpan.innerText = locationName;
    
    try {
        const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`);
        const data = await res.json();
        const temp = Math.round(data.current_weather.temperature);
        const code = data.current_weather.weathercode;
        
        tempH2.innerText = `${temp}°C`;
        
        // 簡單的天氣代碼轉換
        let icon = "fa-cloud";
        let text = "陰天";
        if (code <= 3) { icon = "fa-sun"; text = "晴時多雲"; }
        else if (code <= 60) { icon = "fa-cloud-rain"; text = "有雨"; }
        else { icon = "fa-bolt"; text = "雷雨/雪"; }
        
        descP.innerText = text;
        document.getElementById('weather-icon').className = `fa-solid ${icon} text-4xl mb-1`;
        
    } catch(e) {
        console.error("Weather error", e);
        descP.innerText = "無法取得天氣";
    }
}

// 2. Render Functions
function renderDateSelector() {
    dateScrollContainer.innerHTML = dateList.map(d => `
        <button onclick="changeDate('${d.date}')" 
            class="flex-shrink-0 px-4 py-2 rounded-full text-sm font-medium transition-all
            ${d.date === selectedDate ? 'bg-blue-600 text-white shadow-md' : 'bg-gray-100 text-gray-500'}">
            ${d.full}
        </button>
    `).join('');
}

function getTagStyle(type, tags) {
    if (tags && tags.includes("已預定")) return "tag-reserved";
    if (type === 'food') return "tag-food";
    if (type === 'transport') return "tag-transport";
    return "tag-spot";
}

function getIcon(type) {
    if (type === 'food') return 'fa-utensils';
    if (type === 'transport') return 'fa-train-subway';
    return 'fa-camera';
}

async function renderTimeline(date) {
    window.selectedDate = date; // Update Global
    renderDateSelector();
    timelineContainer.innerHTML = '<div class="text-center mt-10"><i class="fa-solid fa-spinner fa-spin"></i></div>';

    // Fetch from Firestore
    const q = query(collection(db, "itinerary_days"), where("date", "==", date));
    const snapshot = await getDocs(q);
    
    if (snapshot.empty) {
        timelineContainer.innerHTML = `<div class="text-center text-gray-400 mt-10">尚無當日資料<br><small>請點擊右上角重置資料</small></div>`;
        return;
    }

    const dayData = snapshot.docs[0].data();
    
    // 更新天氣
    updateWeather(dayData.lat, dayData.lon, dayData.locationName);

    // 渲染列表
    let html = '';
    dayData.items.sort((a,b) => a.order - b.order).forEach(item => {
        // 分析 Tags
        let tagsHtml = '';
        if (item.tags) {
            item.tags.forEach(tag => {
                let colorClass = "bg-gray-100 text-gray-500";
                if(tag.includes("預定") || tag.includes("必吃")) colorClass = "bg-red-100 text-red-600 font-bold";
                tagsHtml += `<span class="text-[10px] px-2 py-0.5 rounded ${colorClass} mr-1">${tag}</span>`;
            });
        }

        const icon = getIcon(item.type);
        const borderClass = item.type === 'transport' ? 'border-l-4 border-blue-300' : 'border-l-4 border-gray-200';
        
        // 導航按鈕
        const navBtn = item.mapQuery ? `
            <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.mapQuery)}" target="_blank"
               class="absolute right-4 top-4 w-10 h-10 bg-white rounded-full shadow-md flex items-center justify-center text-blue-500 hover:bg-blue-50 z-10">
                <i class="fa-solid fa-location-arrow"></i>
            </a>
        ` : '';

        html += `
        <div class="relative bg-white rounded-xl shadow-sm p-4 mb-4 ${borderClass}">
            ${navBtn}
            <div class="flex gap-4">
                <div class="flex flex-col items-center pt-1 w-12 flex-shrink-0">
                    <span class="text-xs font-bold text-gray-400">${item.time || '--:--'}</span>
                    <div class="w-8 h-8 rounded-full bg-gray-50 flex items-center justify-center mt-1 text-gray-400">
                        <i class="fa-solid ${icon}"></i>
                    </div>
                </div>
                <div class="flex-1 pr-10">
                    <h3 class="font-bold text-gray-800 text-lg leading-tight">${item.title}</h3>
                    <div class="mt-1 mb-2">${tagsHtml}</div>
                    
                    ${item.desc ? `<p class="text-sm text-gray-500 leading-relaxed mb-2">${item.desc}</p>` : ''}
                    
                    ${item.note ? `
                        <div class="bg-yellow-50 p-2 rounded text-xs text-yellow-700 mt-2 border border-yellow-100">
                            <i class="fa-solid fa-lightbulb mr-1"></i> ${item.note}
                        </div>
                    ` : ''}
                </div>
            </div>
        </div>
        `;
    });
    
    timelineContainer.innerHTML = html;
}

// Expose to Global
window.changeDate = (date) => {
    renderTimeline(date);
}

// 3. Seed Data (基於你的 PDF 內容)
// 這是最繁重的工作，我已經幫你把 PDF 內容結構化了
async function seedData() {
    if(!confirm("這將會覆蓋資料庫中的行程，確定嗎？")) return;
    
    seedBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 寫入中...';

    const trips = [
        {
            date: "2024-11-29",
            locationName: "東京秋葉原", lat: 35.698, lon: 139.774, // 秋葉原座標
            items: [
                { order: 1, time: "06:30", type: "transport", title: "虎航 IT280 出發", desc: "高雄(KHH) -> 成田(NRT)", mapQuery: "Kaohsiung International Airport" },
                { order: 2, time: "10:35", type: "transport", title: "抵達 & Skyliner", desc: "成田機場 -> 上野 (車程約1H)", mapQuery: "Narita Airport Station" },
                { order: 3, time: "12:30", type: "spot", title: "Warhammer Store & Café", desc: "秋葉原戰錘咖啡廳", mapQuery: "Warhammer Store & Café Tokyo", tags: ["逛街"] },
                { order: 4, time: "13:30", type: "food", title: "上野平價霜降黑毛和牛", desc: "午餐選擇", mapQuery: "Ueno Station", tags: ["午餐"] },
                { order: 5, time: "15:00", type: "spot", title: "秋葉原 / 上野", desc: "購買日用品、Check-in", mapQuery: "Akihabara Station" },
                { order: 6, time: "18:00", type: "food", title: "鴨 to 蔥 拉麵", desc: "Ramen Kamo to Negi (必吃)", mapQuery: "Ramen Kamo to Negi", tags: ["晚餐", "排隊名店"] }
            ]
        },
        {
            date: "2024-11-30",
            locationName: "川越", lat: 35.925, lon: 139.483,
            items: [
                { order: 1, time: "09:00", type: "spot", title: "東京國立博物館", desc: "早上上野行程", mapQuery: "Tokyo National Museum" },
                { order: 2, time: "11:00", type: "transport", title: "前往川越", desc: "上野 -> 川越車站 (JR/東武)", mapQuery: "Kawagoe Station" },
                { order: 3, time: "12:30", type: "food", title: "小川菊 鰻魚飯", desc: "百年老店 Ogakiku", mapQuery: "Ogakiku", tags: ["午餐", "必吃"] },
                { order: 4, time: "14:00", type: "spot", title: "川越一番街", desc: "藏造老屋街道、時鐘小路星巴克", mapQuery: "Kawagoe Ichibangai Shopping Street", tags: ["拍照"] },
                { order: 5, time: "18:00", type: "food", title: "Shabutatsu 壽喜燒", desc: "西巢鴨店 (預定晚餐)", mapQuery: "Shabutatsu", tags: ["晚餐", "已預定"] }
            ]
        },
        {
            date: "2024-12-01",
            locationName: "鎌倉", lat: 35.319, lon: 139.550,
            items: [
                { order: 1, time: "09:00", type: "transport", title: "前往鎌倉", desc: "上野 -> 鎌倉 (橫須賀線)", mapQuery: "Kamakura Station" },
                { order: 2, time: "10:30", type: "spot", title: "鎌倉高校前", desc: "灌籃高手平交道", mapQuery: "Kamakurakōkō-Mae Station", tags: ["拍照"] },
                { order: 3, time: "12:00", type: "food", title: "江之島午餐", desc: "片瀨江之島附近", mapQuery: "Katase-Enoshima Station" },
                { order: 4, time: "14:00", type: "spot", title: "鶴岡八幡宮", desc: "鎌倉地標", mapQuery: "Tsurugaoka Hachimangu" },
                { order: 5, time: "16:00", type: "spot", title: "橫濱 UNIQLO PARK", desc: "如果有時間可前往", mapQuery: "UNIQLO PARK Yokohama Bayside" }
            ]
        },
        {
            date: "2024-12-02",
            locationName: "東京晴空塔", lat: 35.710, lon: 139.810,
            items: [
                { order: 1, time: "09:30", type: "spot", title: "東京晴空塔 & 街道", desc: "Solamachi 逛街", mapQuery: "Tokyo Solamachi" },
                { order: 2, time: "13:00", type: "food", title: "敘敘苑 燒肉", desc: "Jojoen (已預定 13:00)", mapQuery: "Jojoen Tokyo Skytree Town Solamachi", tags: ["午餐", "已預定", "必吃"] },
                { order: 3, time: "15:00", type: "spot", title: "神樂坂 散策", desc: "東西線 神樂坂站", mapQuery: "Kagurazaka", tags: ["下午茶", "Canal Cafe"] },
                { order: 4, time: "19:00", type: "food", title: "牛舌の檸檬", desc: "新宿燒肉 (晚餐)", mapQuery: "Yakiniku Beef Tongue Lemon Shinjuku", tags: ["晚餐"] }
            ]
        },
        {
            date: "2024-12-03",
            locationName: "澀谷", lat: 35.659, lon: 139.700,
            items: [
                { order: 1, time: "10:00", type: "spot", title: "中目黑 星巴克", desc: "星巴克臻選® 東京烘焙工坊", mapQuery: "Starbucks Reserve Roastery Tokyo", tags: ["拍照"] },
                { order: 2, time: "12:00", type: "food", title: "俺流鹽拉麵", desc: "中目黑店", mapQuery: "Oreryu Shio-Ramen Nakameguro" },
                { order: 3, time: "14:00", type: "spot", title: "代官山 蔦屋書店", desc: "TSUTAYA BOOKS", mapQuery: "Daikanyama T-Site" },
                { order: 4, time: "16:00", type: "spot", title: "Nintendo Tokyo", desc: "澀谷 PARCO 任天堂旗艦店", mapQuery: "Nintendo Tokyo" },
                { order: 5, time: "18:40", type: "spot", title: "SHIBUYA SKY", desc: "澀谷夜景 (已預定 18:40)", mapQuery: "Shibuya Sky", tags: ["已預定", "夜景"] },
                { order: 6, time: "20:00", type: "food", title: "和牛の神様", desc: "澀谷燒肉", mapQuery: "Wagyu No Kamisama Shibuya" }
            ]
        },
        {
            date: "2024-12-04",
            locationName: "六本木", lat: 35.660, lon: 139.729,
            items: [
                { order: 1, time: "10:30", type: "spot", title: "teamLab Borderless", desc: "麻布台之丘 (已預定 10:30)", mapQuery: "teamLab Borderless: MORI Building DIGITAL ART MUSEUM", tags: ["已預定", "展覽"] },
                { order: 2, time: "13:00", type: "food", title: "AFURI 拉麵 / 入鹿", desc: "六本木午餐", mapQuery: "Afuri Roppongi Hills" },
                { order: 3, time: "15:00", type: "spot", title: "台場 鋼彈", desc: "Diver City 東京廣場", mapQuery: "DiverCity Tokyo Plaza" },
                { order: 4, time: "18:00", type: "food", title: "築地 / 銀座", desc: "壽司、酒吧", mapQuery: "Ginza" }
            ]
        },
        {
            date: "2024-12-05",
            locationName: "表參道", lat: 35.665, lon: 139.711,
            items: [
                { order: 1, time: "10:00", type: "spot", title: "淺草寺 / 雷門", desc: "如果前面沒去到，早上可來補", mapQuery: "Senso-ji" },
                { order: 2, time: "13:00", type: "spot", title: "表參道之丘", desc: "Omotesando Hills 逛街", mapQuery: "Omotesando Hills", tags: ["購物"] },
                { order: 3, time: "15:00", type: "food", title: "甜點與下午茶", desc: "Higuma Doughnuts / 水果派", mapQuery: "Higuma Doughnuts x Coffee Wrights" },
                { order: 4, time: "18:00", type: "food", title: "BASO 蕎麥麵", desc: "晚餐選擇", mapQuery: "BASO Omotesando" }
            ]
        },
        {
            date: "2024-12-06",
            locationName: "成田機場", lat: 35.771, lon: 140.392,
            items: [
                { order: 1, time: "10:00", type: "spot", title: "上野最後補貨", desc: "二木的菓子 / 多慶屋", mapQuery: "Ameyoko Shopping Street" },
                { order: 2, time: "13:30", type: "transport", title: "Skyliner 前往機場", desc: "建議提早到機場", mapQuery: "Keisei Ueno Station" },
                { order: 3, time: "16:30", type: "transport", title: "樂桃 MM625", desc: "成田(NRT) -> 桃園(TPE)", mapQuery: "Narita Airport Terminal 1" }
            ]
        }
    ];

    try {
        for (const trip of trips) {
            await setDoc(doc(db, "itinerary_days", trip.date), trip);
        }
        alert("行程資料已成功匯入！");
        location.reload();
    } catch (e) {
        console.error(e);
        alert("匯入失敗，請檢查 Console");
    } finally {
        seedBtn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> 重置資料';
    }
}

// Init
document.addEventListener('DOMContentLoaded', () => {
    seedBtn.addEventListener('click', seedData);
    renderTimeline(selectedDate);
});

// PWA Register
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js')
        .then(() => console.log('SW Registered'))
        .catch(err => console.log('SW Error', err));
}