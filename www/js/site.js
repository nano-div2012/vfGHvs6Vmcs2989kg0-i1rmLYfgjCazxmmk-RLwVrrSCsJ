(function () {
    // The archived site used server-backed state.  This offline recreation keeps
    // its demo state in this browser tab, with an in-memory fallback for sandboxed previews.
    var memoryStorage = window.__rbxMemoryStorage || (window.__rbxMemoryStorage = {});
    function storageGet(key) {
        try { return window.sessionStorage.getItem(key); }
        catch (e) { return Object.prototype.hasOwnProperty.call(memoryStorage, key) ? memoryStorage[key] : null; }
    }
    function storageSet(key, value) {
        try { window.sessionStorage.setItem(key, String(value)); }
        catch (e) { memoryStorage[key] = String(value); }
    }
    function readJSON(key, fallback) {
        try { var value = storageGet(key); return value === null ? JSON.parse(JSON.stringify(fallback)) : JSON.parse(value); }
        catch (e) { return JSON.parse(JSON.stringify(fallback)); }
    }
    function writeJSON(key, value) { storageSet(key, JSON.stringify(value)); }
    function escapeHTML(value) {
        return String(value == null ? '' : value).replace(/[&<>"']/g, function(c) {
            return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
        });
    }
    function asset(path) { return (window.__RBX_ASSETS && window.__RBX_ASSETS[path]) || path; }
    function currentSearch() { return typeof window.__VIRTUAL_SEARCH === 'string' ? window.__VIRTUAL_SEARCH : window.location.search; }
    function navigate(href) {
        if (window.__navigateOffline && window.__navigateOffline(href)) return;
        window.location.href = href;
    }
    // Starts at 123 to match the supplied Home screenshot.
    function getRobux() {
        var v = storageGet('rbx_robux');
        var n = v !== null ? parseInt(v, 10) : 123;
        return Number.isFinite(n) ? n : 123;
    }
    function setRobux(val) {
        storageSet('rbx_robux', String(Math.max(0, Math.floor(val))));
        updateRobuxUI();
    }
    function fmtNum(n) {
        return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }
    function updateRobuxUI() {
        var bal = getRobux();
        var amt = document.getElementById('nav-robux-amount');
        var popBal = document.getElementById('nav-robux-balance');
        if (amt) amt.textContent = fmtNum(bal);
        if (popBal) popBal.textContent = fmtNum(bal) + ' ROBUX';
    }
    updateRobuxUI();

    document.querySelectorAll('.navbar-brand, #nav-home').forEach(function (link) {
        link.href = 'roblox-homepage-2016.html';
    });

    async function personalizeAccount() {
        try {
            var appAccount = JSON.parse(window.localStorage.getItem('rbx-app-account') || 'null');
            var username = appAccount && appAccount.username;
            var canAdmin = !!(username && username.toUpperCase() === 'ROBLOX' && window.localStorage.getItem('rbx-app-session'));
            var rplusHeader = document.getElementById('rplus-header-item');
            var rplusSide = document.getElementById('nav-rplus');
            if (rplusHeader) rplusHeader.hidden = !canAdmin;
            if (rplusSide) {
                rplusSide.hidden = !canAdmin;
                if (rplusSide.parentElement) rplusSide.parentElement.hidden = !canAdmin;
            }
            if (!username && window.websim && typeof window.websim.getUser === 'function') {
                try {
                    var player = await window.websim.getUser();
                    if (player && player.username) username = player.username;
                } catch (e) {}
            }
            if (!username) return;
            if (String(username).toUpperCase() === 'ROBLOX') username = 'ROBLOX';
            var sideName = document.querySelector('#navigation .text-lead a');
            if (sideName) sideName.textContent = username;
            document.querySelectorAll('[data-current-username]').forEach(function (el) { el.textContent = username; });
            var homeGreeting = document.querySelector('#HomeContainer .home-header h1 a');
            if (homeGreeting) homeGreeting.textContent = 'Hello, ' + username + '!';
        } catch (e) {}
    }
    personalizeAccount();

    // Shared demo data.  Item purchases, friend requests and messages survive navigation.
    var DEFAULT_OWNED = [1029025, 1028606, 63690008, 48474294, 144076358, 144076760, 144075659];
    var DEFAULT_FRIENDS = {
        friends: ['156', '261', '80254', '504316', '691357', '15960607'],
        following: ['1', '2231221', '80254'],
        followers: ['156', '261', '691357', '80254'],
        requests: ['295182', '19660829']
    };
    var DEFAULT_MESSAGES = [
        {id: 'welcome', folder: 'inbox', from: 'ROBLOX', to: 'username', subject: 'Welcome to ROBLOX!', body: 'Welcome to ROBLOX! Explore games, customize your avatar, and have fun with your friends.\n\n- The ROBLOX Team', date: '8/17/2017', unread: true, avatar: 'images/Thumbnails/avatars/user_1_head.png'},
        {id: 'builderman', folder: 'inbox', from: 'builderman', to: 'username', subject: 'Welcome to the community', body: 'Hi there! Glad to see you on ROBLOX. There are plenty of great places to explore and friends to meet.\n\nSee you in game!', date: '8/16/2017', unread: true, avatar: 'images/Thumbnails/avatars/user_156_head.png'},
        {id: 'news2017', folder: 'news', from: 'ROBLOX', to: 'username', subject: 'The latest from ROBLOX', body: 'Discover new games, events, and items in the catalog.', date: '8/15/2017', unread: false, avatar: 'images/Thumbnails/avatars/user_1_head.png'}
    ];
    function getOwnedItems() {
        var items = readJSON('rbx_owned_items', DEFAULT_OWNED);
        return Array.isArray(items) ? items.map(Number) : DEFAULT_OWNED.slice();
    }
    function ownsItem(id) { return getOwnedItems().indexOf(Number(id)) !== -1; }
    function addOwnedItem(id) {
        var items = getOwnedItems();
        id = Number(id);
        if (items.indexOf(id) === -1) { items.push(id); writeJSON('rbx_owned_items', items); }
    }
    function getFriendsState() {
        var data = readJSON('rbx_friends_state', DEFAULT_FRIENDS);
        if (!data || !Array.isArray(data.friends) || !Array.isArray(data.requests)) return JSON.parse(JSON.stringify(DEFAULT_FRIENDS));
        if (!Array.isArray(data.following)) data.following = [];
        if (!Array.isArray(data.followers)) data.followers = [];
        return data;
    }
    function getMessages() {
        var data = readJSON('rbx_messages', DEFAULT_MESSAGES);
        return Array.isArray(data) ? data : JSON.parse(JSON.stringify(DEFAULT_MESSAGES));
    }
    function updateBadges() {
        var friends = getFriendsState();
        var messages = getMessages();
        function badge(id, count, label) {
            var parent = document.getElementById(id);
            if (!parent) return;
            var el = parent.querySelector('.archive-nav-badge');
            if (!count) { if (el) el.remove(); return; }
            if (!el) { el = document.createElement('span'); el.className = 'notification-blue archive-nav-badge'; parent.appendChild(el); }
            el.textContent = count > 99 ? '99+' : String(count);
            el.setAttribute('aria-label', count + ' ' + label);
        }
        badge('nav-message', messages.filter(function (m) { return m.folder === 'inbox' && m.unread; }).length, 'unread messages');
        badge('nav-friends', friends.requests.length, 'friend requests');
        var active = {Home:'nav-home', Avatar:'nav-character', Inventory:'nav-inventory', Friends:'nav-friends', Groups:'nav-group', Messages:'nav-message'};
        var page = document.body.getAttribute('data-internal-page-name');
        document.querySelectorAll('.nav-left-active').forEach(function (el) { el.classList.remove('nav-left-active'); });
        var selected = document.getElementById(active[page]);
        if (selected) selected.classList.add('nav-left-active');
    }
    function addReceipt(item) {
        var messages = getMessages();
        messages.unshift({id: 'purchase-' + Date.now() + '-' + item.id, folder: 'inbox', from: 'ROBLOX', to: 'username',
            subject: 'Purchase: ' + item.name, body: 'You purchased ' + item.name + ' for ' + (item.price ? 'R$ ' + fmtNum(item.price) : 'Free') + (item.type === 'pass' ? '.\n\nFind it in your Inventory under Game Passes.' : '.\n\nFind it in your Inventory or wear it in the Avatar Editor.'),
            date: 'Just now', unread: true, avatar: 'images/Thumbnails/avatars/user_1_head.png'});
        writeJSON('rbx_messages', messages); updateBadges();
    }

    // === Classic 2016/2017 Games Dataset ===
    var GAMES = [
        {
            id: '189707',
            name: 'Natural Disaster Survival',
            creator: 'Stickmasterluke',
            playing: 6412,
            playingStr: '6,412 Playing',
            up: 412890,
            down: 41230,
            favs: '1,420K+',
            visits: '398M+',
            created: '3/28/2008',
            updated: '8/14/2017',
            maxPlayers: 30,
            genre: 'Adventure',
            sorts: ['popular', 'top-rated', 'recommended', 'featured'],
            icon: 'images/Thumbnails/games/icon_189707.png',
            slides: ['images/Thumbnails/games/wide_189707_0.png', 'images/Thumbnails/games/wide_189707_1.png'],
            desc: 'Quickly, run around in circles! Your life depends on it!\n\nSurvive 11 terrifying disasters across 16 classic destructible maps — earthquakes, tornadoes, volcanic eruptions, acid rain, flash floods, blizzards, and meteor showers!'
        },
        {
            id: '155615604',
            name: 'Prison Life',
            creator: 'Aesthetical',
            playing: 14210,
            playingStr: '14,210 Playing',
            up: 589200,
            down: 95100,
            favs: '1,890K+',
            visits: '512M+',
            created: '5/4/2014',
            updated: '8/02/2017',
            maxPlayers: 24,
            genre: 'Town and City',
            sorts: ['popular', 'top-earning', 'recommended'],
            icon: 'images/Thumbnails/games/icon_155615604.png',
            slides: ['images/Thumbnails/games/wide_155615604_0.png', 'images/Thumbnails/games/wide_155615604_1.png'],
            desc: 'Live the life of a Prisoner and orchestrate a daring escape from Redwood Prison, or patrol the yard as a Prison Guard to keep order!'
        },
        {
            id: '142823291',
            name: 'Murder Mystery 2',
            creator: 'Nikilis',
            playing: 12845,
            playingStr: '12,845 Playing',
            up: 695400,
            down: 52300,
            favs: '2,150K+',
            visits: '640M+',
            created: '1/18/2014',
            updated: '8/16/2017',
            maxPlayers: 12,
            genre: 'Horror',
            sorts: ['popular', 'top-earning', 'top-rated', 'featured'],
            icon: 'images/Thumbnails/games/icon_142823291.png',
            slides: ['images/Thumbnails/games/wide_142823291_0.png', 'images/Thumbnails/games/wide_142823291_1.png'],
            desc: 'Can you solve the Mystery and survive each round?\n\nINNOCENTS: Run and hide from the Murderer. Use your detective skills to expose the Murderer.\nSHERIFF: Work with the Innocents; you are the only one with a weapon who can take down the Murderer.\nMURDERER: Eliminate everyone. Do not get shot by the sheriff.'
        },
        {
            id: '292439477',
            name: 'Phantom Forces',
            creator: 'StyLiS Studios',
            playing: 9530,
            playingStr: '9,530 Playing',
            up: 540120,
            down: 46800,
            favs: '1,310K+',
            visits: '285M+',
            created: '8/31/2015',
            updated: '8/15/2017',
            maxPlayers: 32,
            genre: 'Military',
            sorts: ['popular', 'top-earning', 'top-rated', 'featured'],
            icon: 'images/Thumbnails/games/icon_292439477.png',
            slides: ['images/Thumbnails/games/wide_292439477_0.png', 'images/Thumbnails/games/wide_292439477_1.png'],
            desc: 'Tactical modern first-person shooter featuring bullet drop, muzzle velocity, Team Deathmatch, Flare Domination, and King of the Hill.'
        },
        {
            id: '192800',
            name: 'Work at a Pizza Place',
            creator: 'Dued1',
            playing: 8940,
            playingStr: '8,940 Playing',
            up: 612000,
            down: 39100,
            favs: '1,960K+',
            visits: '475M+',
            created: '3/29/2008',
            updated: '8/12/2017',
            maxPlayers: 16,
            genre: 'Town and City',
            sorts: ['popular', 'top-earning', 'top-rated', 'recommended'],
            icon: 'images/Thumbnails/games/icon_192800.png',
            slides: ['images/Thumbnails/games/wide_192800_0.png', 'images/Thumbnails/games/wide_192800_1.png'],
            desc: 'Work together with your team to fulfill pizza orders at Builder Brothers Pizza! Play as Cashier, Cook, Pizza Boxer, Delivery Driver, Supplier, or Manager, then use your paychecks to upgrade and furnish your house!'
        },
        {
            id: '205224386',
            name: 'Hide and Seek Extreme',
            creator: 'Tim7775',
            playing: 7315,
            playingStr: '7,315 Playing',
            up: 328400,
            down: 36500,
            favs: '1,120K+',
            visits: '310M+',
            created: '1/17/2015',
            updated: '7/22/2017',
            maxPlayers: 13,
            genre: 'Adventure',
            sorts: ['popular', 'recommended'],
            icon: 'images/Thumbnails/games/icon_205224386.png',
            slides: ['images/Thumbnails/games/wide_205224386_0.png', 'images/Thumbnails/games/wide_205224386_1.png'],
            desc: 'Welcome to Hide and Seek Extreme! Every round, one player is chosen to be "It". Each "It" character has a unique special ability to help catch hiders across giant bedrooms, kitchens, workshops, and backyards!'
        },
        {
            id: '9689581',
            name: 'ROBLOX High School',
            creator: 'Cindering',
            playing: 6190,
            playingStr: '6,190 Playing',
            up: 289000,
            down: 54900,
            favs: '1,480K+',
            visits: '355M+',
            created: '9/12/2009',
            updated: '8/10/2017',
            maxPlayers: 25,
            genre: 'Town and City',
            sorts: ['popular', 'top-earning', 'recommended'],
            icon: 'images/Thumbnails/games/icon_9689581.png',
            slides: ['images/Thumbnails/games/wide_9689581_0.png', 'images/Thumbnails/games/wide_9689581_1.png'],
            desc: 'Hang out with friends in the town of Robloxia! Attend classes, customize your avatar in the Dress-Up editor, buy your dream house, drive sports cars, and party at Club Red!'
        },
        {
            id: '69184822',
            name: 'Theme Park Tycoon 2',
            creator: 'Den_S',
            playing: 5890,
            playingStr: '5,890 Playing',
            up: 318000,
            down: 20300,
            favs: '890K+',
            visits: '165M+',
            created: '1/02/2012',
            updated: '8/15/2017',
            maxPlayers: 6,
            genre: 'Town and City',
            sorts: ['top-earning', 'top-rated', 'featured'],
            icon: 'images/Thumbnails/games/icon_69184822.png',
            slides: ['images/Thumbnails/games/wide_69184822_0.png', 'images/Thumbnails/games/wide_69184822_1.png'],
            desc: 'Build your very own theme park in Theme Park Tycoon 2! Construct custom rollercoasters, water rides, food stalls, and scenery to keep your park guests thrilled!'
        },
        {
            id: '183364845',
            name: 'Speed Run 4',
            creator: 'Vurse',
            playing: 4125,
            playingStr: '4,125 Playing',
            up: 376000,
            down: 66200,
            favs: '1,240K+',
            visits: '295M+',
            created: '10/24/2014',
            updated: '8/05/2017',
            maxPlayers: 20,
            genre: 'Adventure',
            sorts: ['popular', 'recommended', 'featured'],
            icon: 'images/Thumbnails/games/icon_183364845.png',
            slides: ['images/Thumbnails/games/wide_183364845_0.png', 'images/Thumbnails/games/wide_183364845_1.png'],
            desc: 'Run through 30 fast-paced platforming levels with upbeat music, wild themes, and gravity-defying jumps! Can you beat every stage and unlock the secret Dimension?'
        },
        {
            id: '277751860',
            name: 'Epic Minigames',
            creator: 'TypicalType',
            playing: 3760,
            playingStr: '3,760 Playing',
            up: 264000,
            down: 22900,
            favs: '780K+',
            visits: '142M+',
            created: '7/31/2015',
            updated: '8/17/2017',
            maxPlayers: 16,
            genre: 'Adventure',
            sorts: ['top-rated', 'recommended', 'featured'],
            icon: 'images/Thumbnails/games/icon_277751860.png',
            slides: ['images/Thumbnails/games/wide_277751860_0.png', 'images/Thumbnails/games/wide_277751860_1.png'],
            desc: 'Welcome to Epic Minigames! Enjoy a growing selection of over 60 unique, exciting minigames — win rounds to earn points, level up, and collect pets, titles, and gear!'
        },
        {
            id: '258258996',
            name: "Miner's Haven",
            creator: 'berezaa Games™',
            playing: 3480,
            playingStr: '3,480 Playing',
            up: 235873,
            down: 38596,
            favs: '517K+',
            visits: '66M+',
            created: '6/12/2015',
            updated: '8/11/2017',
            maxPlayers: 4,
            genre: 'Building',
            sorts: ['top-earning', 'top-rated', 'featured'],
            icon: 'images/Thumbnails/games/icon_258258996.png',
            slides: ['images/Thumbnails/games/wide_258258996_0.png', 'images/Thumbnails/games/wide_258258996_1.png'],
            desc: "A sandbox-based strategy tycoon game where you make the rules! Miner's Haven features hundreds of upgraders, furnaces, and Reborn items, and all of your base data saves automatically."
        },
        {
            id: '164051105',
            name: 'Super Bomb Survival',
            creator: 'Polyhex',
            playing: 1920,
            playingStr: '1,920 Playing',
            up: 198400,
            down: 10400,
            favs: '540K+',
            visits: '74M+',
            created: '7/04/2014',
            updated: '8/09/2017',
            maxPlayers: 15,
            genre: 'Comedy',
            sorts: ['top-rated', 'recommended', 'featured'],
            icon: 'images/Thumbnails/games/icon_164051105.png',
            slides: ['images/Thumbnails/games/wide_164051105_0.png', 'images/Thumbnails/games/wide_164051105_1.png'],
            desc: 'Explosives rain from the sky in this physics-driven survival game! Unlock dozens of skills and perks, dodge homing missiles, and survive 2.5 minutes of total mayhem!'
        },
        {
            id: 'default',
            name: 'game name',
            creator: 'username',
            playing: 1366,
            playingStr: '1 366 Playing',
            up: 830,
            down: 170,
            favs: '12K+',
            visits: '1.4M+',
            created: '6/18/2016',
            updated: '8/17/2017',
            maxPlayers: 12,
            genre: 'Western',
            sorts: ['recommended'],
            icon: 'images/Thumbnails/place_western.png',
            slides: ['images/Thumbnails/games/wide_default_0.png'],
            desc: 'Explore the classic ROBLOX Western frontier town! Team up with friends around the saloon, ride horses across the canyon, and defend the gold train from bandits.'
        }
    ];

    // === Classic 2016/2017 Catalog Dataset ===
    var CATALOG_ITEMS = [
        { id: 21070012, name: 'Dominus Empyreus', creator: 'ROBLOX', price: 850000, cat: 'Collectibles', sub: 'Hats', genre: 'All', restriction: 'limited-unique', remaining: 26, featured: true, favs: 98400 },
        { id: 1365767, name: 'Valkyrie Helm', creator: 'ROBLOX', price: 50000, cat: 'Accessories', sub: 'Hats', genre: 'Adventure', restriction: '', featured: true, favs: 145200 },
        { id: 1285307, name: 'Sparkle Time Fedora', creator: 'ROBLOX', price: 420000, cat: 'Collectibles', sub: 'Hats', genre: 'Town and City', restriction: 'limited-unique', remaining: 100, featured: true, favs: 84100 },
        { id: 11748356, name: "Clockwork's Shades", creator: 'ROBLOX', price: 175000, cat: 'Collectibles', sub: 'Face', genre: 'Town and City', restriction: 'limited', featured: true, favs: 67300 },
        { id: 16630147, name: 'Beautiful Hair for Beautiful People', creator: 'ROBLOX', price: 95, cat: 'Accessories', sub: 'Hair', genre: 'Town and City', restriction: '', featured: true, favs: 312000 },
        { id: 20573078, name: 'Shaggy', creator: 'ROBLOX', price: 1450, cat: 'Collectibles', sub: 'Hair', genre: 'Town and City', restriction: 'limited', featured: true, favs: 289000 },
        { id: 1029025, name: 'The Classic ROBLOX Fedora', creator: 'ROBLOX', price: 58000, cat: 'Collectibles', sub: 'Hats', genre: 'Adventure', restriction: 'limited', featured: true, favs: 91200 },
        { id: 1028606, name: 'Red Baseball Cap', creator: 'ROBLOX', price: 7, cat: 'Accessories', sub: 'Hats', genre: 'Sports', restriction: '', status: 'sale', wasPrice: 25, featured: true, favs: 54000 },
        { id: 7074764, name: 'Chill', creator: 'ROBLOX', price: 15, cat: 'Body Parts', sub: 'Faces', genre: 'Comedy', restriction: '', status: 'sale', wasPrice: 30, featured: true, favs: 198000 },
        { id: 8329679, name: 'Stitchface', creator: 'ROBLOX', price: 4000, cat: 'Body Parts', sub: 'Faces', genre: 'Horror', restriction: '', featured: true, favs: 112000 },
        { id: 7699174, name: 'Silly Fun', creator: 'ROBLOX', price: 650, cat: 'Collectibles', sub: 'Faces', genre: 'Comedy', restriction: 'limited', featured: false, favs: 74000 },
        { id: 63690008, name: 'Pal Hair', creator: 'ROBLOX', price: 0, noPriceText: 'Free', cat: 'Accessories', sub: 'Hair', genre: 'All', restriction: '', featured: true, favs: 420000 },
        { id: 48474294, name: 'ROBLOX Girl - Hair', creator: 'ROBLOX', price: 0, noPriceText: 'Free', cat: 'Accessories', sub: 'Hair', genre: 'All', restriction: '', featured: false, favs: 260000 },
        { id: 130213380, name: 'Holiday Crown', creator: 'ROBLOX', price: 120, cat: 'Accessories', sub: 'Hats', genre: 'Adventure', restriction: '', status: 'new', featured: true, favs: 49000 },
        { id: 10472779, name: 'Bloxy Cola', creator: 'ROBLOX', price: 50, cat: 'Gear', sub: 'PowerUp', genre: 'Town and City', restriction: '', featured: true, favs: 185000 },
        { id: 16688968, name: 'Gravity Coil', creator: 'ROBLOX', price: 250, cat: 'Gear', sub: 'Navigation', genre: 'Sci-Fi', restriction: '', featured: true, favs: 274000 },
        { id: 11999247, name: 'Subspace Tripmine', creator: 'ROBLOX', price: 150, cat: 'Gear', sub: 'Explosive', genre: 'Military', restriction: '', featured: false, favs: 162000 },
        { id: 125013769, name: 'Linked Sword', creator: 'ROBLOX', price: 100, cat: 'Gear', sub: 'Melee', genre: 'Fighting', restriction: '', featured: true, favs: 210000 },
        { id: 144076358, name: 'Blue Plaid Shirt', creator: 'ROBLOX', price: 5, cat: 'Clothing', sub: 'Shirts', genre: 'Town and City', restriction: '', featured: true, favs: 330000 },
        { id: 144076760, name: 'Dark Green Jeans', creator: 'ROBLOX', price: 5, cat: 'Clothing', sub: 'Pants', genre: 'Town and City', restriction: '', featured: false, favs: 290000 }
    ];

    // Resolve the same local thumbnails through the embedded map in the standalone file.
    GAMES.forEach(function (game) { game.icon = asset(game.icon); game.slides = game.slides.map(asset); });
    window.RBX_ARCHIVE = { GAMES: GAMES, CATALOG_ITEMS: CATALOG_ITEMS, getRobux: getRobux, setRobux: setRobux, fmtNum: fmtNum,
        readJSON: readJSON, writeJSON: writeJSON, escapeHTML: escapeHTML, asset: asset, navigate: navigate, currentSearch: currentSearch,
        getOwnedItems: getOwnedItems, ownsItem: ownsItem, addOwnedItem: addOwnedItem, getFriendsState: getFriendsState,
        getMessages: getMessages, updateBadges: updateBadges, addReceipt: addReceipt };

    // === Shared Modal Helper (Buy Item & Starting ROBLOX...) ===
    function ensureModal() {
        var el = document.getElementById('rbx-global-modal');
        if (el) return el;
        el = document.createElement('div');
        el.id = 'rbx-global-modal';
        el.className = 'rbx-modal-backdrop';
        el.innerHTML =
            '<div class="rbx-modal-box">' +
                '<div class="rbx-modal-header"><h4 id="rbx-modal-title">ROBLOX</h4><button class="rbx-modal-close" id="rbx-modal-close">&times;</button></div>' +
                '<div class="rbx-modal-body" id="rbx-modal-body"></div>' +
                '<div class="rbx-modal-footer" id="rbx-modal-footer"></div>' +
            '</div>';
        document.body.appendChild(el);
        el.addEventListener('click', function (e) {
            if (e.target === el || e.target.id === 'rbx-modal-close') el.classList.remove('open');
        });
        return el;
    }

    function openPurchaseModal(opts) {
        var modal = ensureModal();
        var titleEl = document.getElementById('rbx-modal-title');
        var bodyEl = document.getElementById('rbx-modal-body');
        var footEl = document.getElementById('rbx-modal-footer');
        var bal = getRobux();
        var price = opts.price || 0;

        if (price > bal) {
            var diff = price - bal;
            titleEl.textContent = 'Insufficient Funds';
            bodyEl.innerHTML =
                '<img src="' + opts.thumb + '" style="width:110px;height:110px;margin-bottom:10px;border-radius:3px;" alt="" />' +
                '<p>You need <span class="icon-robux-16x16"></span> <span class="text-robux">' + fmtNum(diff) + '</span> more ROBUX to purchase <strong>' + opts.name + '</strong>.</p>';
            footEl.innerHTML =
                '<a class="btn-primary-md" id="modal-add-robux">Buy ROBUX (+1,000)</a>' +
                '<a class="btn-control-md" id="modal-cancel">Cancel</a>';
            modal.classList.add('open');
            document.getElementById('modal-cancel').onclick = function () { modal.classList.remove('open'); };
            document.getElementById('modal-add-robux').onclick = function () {
                setRobux(getRobux() + 1000);
                openPurchaseModal(opts);
            };
        } else {
            titleEl.textContent = 'Buy Item';
            var priceHtml = price === 0
                ? '<strong class="text-robux">Free</strong>'
                : '<span class="icon-robux-16x16"></span> <span class="text-robux">' + fmtNum(price) + '</span>';
            bodyEl.innerHTML =
                '<img src="' + opts.thumb + '" style="width:110px;height:110px;margin-bottom:10px;border-radius:3px;" alt="" />' +
                '<p>Would you like to buy <strong>' + opts.name + '</strong> from ' + (opts.creator || 'ROBLOX') + ' for ' + priceHtml + '?</p>' +
                '<p class="xsmall text-label" style="margin-top:6px;">Your balance after this transaction will be R$ ' + fmtNum(bal - price) + '.</p>';
            footEl.innerHTML =
                '<a class="btn-primary-md" id="modal-confirm-buy">Buy Now</a>' +
                '<a class="btn-control-md" id="modal-cancel">Cancel</a>';
            modal.classList.add('open');
            document.getElementById('modal-cancel').onclick = function () { modal.classList.remove('open'); };
            document.getElementById('modal-confirm-buy').onclick = function () {
                setRobux(bal - price);
                titleEl.textContent = 'Purchase Complete!';
                bodyEl.innerHTML =
                    '<img src="' + opts.thumb + '" style="width:110px;height:110px;margin-bottom:10px;border-radius:3px;" alt="" />' +
                    '<p>You have successfully bought <strong>' + opts.name + '</strong>!</p>';
                footEl.innerHTML = '<a class="btn-secondary-md" id="modal-ok">OK</a>';
                document.getElementById('modal-ok').onclick = function () { modal.classList.remove('open'); };
                if (opts.onBought) opts.onBought();
            };
        }
    }

    function openPlaceLauncherModal(gameName, thumb) {
        var modal = ensureModal();
        document.getElementById('rbx-modal-title').textContent = 'ROBLOX';
        document.getElementById('rbx-modal-body').innerHTML =
            '<img src="' + thumb + '" style="width:96px;height:96px;border-radius:4px;margin-bottom:12px;" alt="" />' +
            '<p style="font-size:18px;font-weight:500;margin-bottom:6px;">Starting ROBLOX...</p>' +
            '<p class="text-label small">Joining <strong>' + gameName + '</strong> — ROBLOX is now loading. Get ready to play!</p>';
        document.getElementById('rbx-modal-footer').innerHTML =
            '<a class="btn-control-md" id="modal-close-launch">Cancel</a>';
        modal.classList.add('open');
        document.getElementById('modal-close-launch').onclick = function () { modal.classList.remove('open'); };
    }

    function showDialog(title, body, footer) {
        var modal = ensureModal();
        document.getElementById('rbx-modal-title').textContent = title;
        document.getElementById('rbx-modal-body').innerHTML = body;
        document.getElementById('rbx-modal-footer').innerHTML = footer || '<button type="button" class="btn-control-md" id="dialog-done">Close</button>';
        modal.classList.add('open');
        var done = document.getElementById('dialog-done');
        if (done) done.onclick = function () { modal.classList.remove('open'); };
        return modal;
    }
    window.RBX_ARCHIVE.openPurchaseModal = openPurchaseModal;
    window.RBX_ARCHIVE.openPlaceLauncherModal = openPlaceLauncherModal;
    window.RBX_ARCHIVE.showDialog = showDialog;
    window.RBX_ARCHIVE.closeDialog = function () { var m = document.getElementById('rbx-global-modal'); if (m) m.classList.remove('open'); };

    // === Shared Header, Universal Search, Popovers, & Chat Drawer ===
    var navCollapse = document.getElementById('rbx-nav-collapse-btn');
    var nav = document.getElementById('navigation');
    if (navCollapse && nav) {
        navCollapse.addEventListener('click', function () {
            nav.classList.toggle('nav-show');
        });
    }

    var searchInput = document.getElementById('navbar-search-input');
    var searchDropdown = document.getElementById('navbar-search-dropdown');
    var searchBtn = document.getElementById('navbar-search-btn');
    if (searchInput && searchDropdown) {
        searchInput.addEventListener('input', function () {
            var val = searchInput.value.trim();
            var spans = searchDropdown.querySelectorAll('.rbx-navbar-search-string');
            for (var i = 0; i < spans.length; i++) spans[i].textContent = val;
            var opts = searchDropdown.querySelectorAll('.rbx-navbar-search-option a');
            for (var j = 0; j < opts.length; j++) {
                var cat = opts[j].getAttribute('data-search-target') || 'games';
                var searchTargets = { games:'games.html', catalog:'catalog.html', people:'friends.html', groups:'groups.html', library:'inventory.html' };
                opts[j].setAttribute('href', (searchTargets[cat] || 'games.html') + '?q=' + encodeURIComponent(val));
            }
            searchDropdown.style.display = val.length > 0 ? 'block' : '';
        });
        searchInput.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                var q = searchInput.value.trim();
                var pageName = document.body.getAttribute('data-internal-page-name');
                navigate(({Catalog:'catalog.html', Friends:'friends.html', Groups:'groups.html', Inventory:'inventory.html'}[pageName] || 'games.html') + (q ? '?q=' + encodeURIComponent(q) : ''));
            }
        });
        if (searchBtn) {
            searchBtn.addEventListener('click', function (e) {
                e.preventDefault();
                var q = searchInput.value.trim();
                var pageName = document.body.getAttribute('data-internal-page-name');
                navigate(({Catalog:'catalog.html', Friends:'friends.html', Groups:'groups.html', Inventory:'inventory.html'}[pageName] || 'games.html') + (q ? '?q=' + encodeURIComponent(q) : ''));
            });
        }
        document.addEventListener('click', function (e) {
            if (!e.target.closest('#navbar-universal-search')) {
                searchDropdown.style.display = '';
            }
        });
    }

    var mobileSearchBtn = document.querySelector('[data-toggle="toggle-search"]');
    var searchWrap = document.getElementById('navbar-universal-search');
    if (mobileSearchBtn && searchWrap) {
        mobileSearchBtn.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            searchWrap.classList.toggle('mobile-search-open');
            if (searchWrap.classList.contains('mobile-search-open') && searchInput) searchInput.focus();
        });
    }

    function bindPopover(btnId, popId) {
        var btn = document.getElementById(btnId);
        var pop = document.getElementById(popId);
        if (!btn || !pop) return;
        btn.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            var open = pop.style.display === 'block';
            var s = document.getElementById('popover-setting');
            var r = document.getElementById('popover-robux');
            if (s) s.style.display = 'none';
            if (r) r.style.display = 'none';
            pop.style.display = open ? 'none' : 'block';
        });
    }
    bindPopover('btn-popover-setting', 'popover-setting');
    bindPopover('nav-robux-icon', 'popover-robux');
    document.addEventListener('click', function () {
        var s = document.getElementById('popover-setting');
        var r = document.getElementById('popover-robux');
        if (s) s.style.display = 'none';
        if (r) r.style.display = 'none';
    });

    // Buy ROBUX quick top-up buttons across header & Catalog
    document.addEventListener('click', function (e) {
        var br = e.target.closest('[data-action="buy-robux"]');
        if (br) {
            e.preventDefault();
            var modal = ensureModal();
            document.getElementById('rbx-modal-title').textContent = 'Buy ROBUX';
            document.getElementById('rbx-modal-body').innerHTML =
                '<p style="margin-bottom:10px;">Select a classic 2017 ROBUX package to add to your demo balance:</p>' +
                '<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">' +
                    '<a class="btn-primary-sm" data-add-rbx="400">+400 R$</a>' +
                    '<a class="btn-primary-sm" data-add-rbx="800">+800 R$</a>' +
                    '<a class="btn-primary-sm" data-add-rbx="2000">+2,000 R$</a>' +
                    '<a class="btn-control-sm" data-set-rbx="123">Reset to 123 R$</a>' +
                '</div>';
            document.getElementById('rbx-modal-footer').innerHTML = '<a class="btn-control-md" id="modal-close-rbx">Close</a>';
            modal.classList.add('open');
            document.getElementById('modal-close-rbx').onclick = function () { modal.classList.remove('open'); };
            modal.querySelectorAll('[data-add-rbx]').forEach(function (b) {
                b.onclick = function () {
                    setRobux(getRobux() + parseInt(b.getAttribute('data-add-rbx'), 10));
                    modal.classList.remove('open');
                };
            });
            var rst = modal.querySelector('[data-set-rbx]');
            if (rst) rst.onclick = function () { setRobux(123); modal.classList.remove('open'); };
        }
    });

    var chatContainer = document.getElementById('chat-container');
    var chatHeader = document.getElementById('chat-header');
    var chatBody = document.getElementById('chat-body');
    var chatGroupIcon = document.getElementById('chat-group-create');
    if (chatHeader && chatContainer) {
        chatHeader.addEventListener('click', function () {
            var isCollapsed = chatContainer.classList.toggle('collapsed');
            chatBody.style.display = isCollapsed ? 'none' : 'block';
            if (chatGroupIcon) chatGroupIcon.style.display = isCollapsed ? 'none' : 'block';
        });
    }

    window.__runPageControllers = function () {
    updateBadges();
    // Home page My Feed Share button
    var shareBtn = document.getElementById('shareButton');
    var statusInput = document.getElementById('txtStatusMessage');
    var feedList = document.getElementById('feed-list');
    if (shareBtn && statusInput && feedList) {
        shareBtn.addEventListener('click', function () {
            var txt = statusInput.value.trim();
            if (!txt) return;
            var li = document.createElement('li');
            li.className = 'list-item';
            li.innerHTML = '<a href="inventory.html" class="avatar avatar-headshot-md list-header"><img src="' + asset('images/Thumbnails/avatar_main.png') + '" class="avatar-card-image" alt="username" /></a>' +
                '<div class="list-body"><p class="list-content"><a href="#profile" class="text-name">username</a></p><p class="feedtext"></p><span class="xsmall text-date-hint">Just now</span></div>';
            li.querySelector('.feedtext').textContent = '"' + txt + '"';
            feedList.insertBefore(li, feedList.firstChild);
            statusInput.value = '';
        });
    }

    // === Helper: Render an Archived 2017 Game Card ===
    function buildGameCardHTML(g) {
        var total = g.up + g.down;
        var pct = total === 0 ? 0 : Math.round((100 * g.up) / total);
        var noVotes = total === 0 ? 'no-votes' : '';
        return (
            '<li class="list-item game-card">' +
                '<div class="game-card-container">' +
                    '<a href="game.html?id=' + encodeURIComponent(g.id) + '" class="game-card-link">' +
                        '<div class="game-card-thumb-container">' +
                            '<img class="game-card-thumb" src="' + g.icon + '" alt="' + g.name + '" />' +
                        '</div>' +
                        '<div class="text-overflow game-card-name" title="' + g.name + '">' + g.name + '</div>' +
                        '<div class="game-card-name-secondary">' + g.playingStr + '</div>' +
                        '<div class="game-card-vote">' +
                            '<div class="vote-bar" data-voting-processed="true">' +
                                '<div class="vote-thumbs-up"><span class="icon-like-gray-16x16"></span></div>' +
                                '<div class="vote-container" data-upvotes="' + g.up + '" data-downvotes="' + g.down + '">' +
                                    '<div class="vote-background ' + noVotes + '"></div>' +
                                    '<div class="vote-percentage" style="width: ' + pct + '%;"></div>' +
                                    '<div class="vote-mask">' +
                                        '<div class="segment seg-1"></div><div class="segment seg-2"></div><div class="segment seg-3"></div><div class="segment seg-4"></div>' +
                                    '</div>' +
                                '</div>' +
                                '<div class="vote-thumbs-down"><span class="icon-dislike-gray-16x16"></span></div>' +
                            '</div>' +
                            '<div class="vote-counts">' +
                                '<div class="vote-down-count">' + fmtNum(g.down) + '</div>' +
                                '<div class="vote-up-count">' + fmtNum(g.up) + '</div>' +
                            '</div>' +
                        '</div>' +
                    '</a>' +
                    '<span class="game-card-footer">' +
                        '<span class="creator"><span class="text-label xsmall">By </span><a class="text-link xsmall text-overflow" href="game.html?id=' + encodeURIComponent(g.id) + '">' + g.creator + '</a></span>' +
                    '</span>' +
                '</div>' +
            '</li>'
        );
    }

    // === Page Controller 1: Games Discovery Page (/games -> games.html) ===
    if (document.body.getAttribute('data-internal-page-name') === 'Games') {
        var wrapper = document.getElementById('ResponsiveWrapper');
        var listsContainer = document.getElementById('GamesListsContainer');
        var params = new URLSearchParams(currentSearch());
        var currentSort = params.get('sort') || 'default';
        var currentGenre = params.get('genre') || 'All';
        var currentQuery = (params.get('q') || '').trim();
        if (currentQuery && searchInput) searchInput.value = currentQuery;

        var SORTS = [
            { key: 'popular', title: 'Popular', fn: function (a, b) { return b.playing - a.playing; } },
            { key: 'top-earning', title: 'Top Earning', fn: function (a, b) { return (b.playing * 2 + b.up) - (a.playing * 2 + a.up); } },
            { key: 'top-rated', title: 'Top Rated', fn: function (a, b) { return (b.up / (b.up + b.down || 1)) - (a.up / (a.up + a.down || 1)); } },
            { key: 'recommended', title: 'Recommended', fn: function (a, b) { return b.up - a.up; } },
            { key: 'featured', title: 'Featured', fn: function (a, b) { return (b.sorts.indexOf('featured') >= 0 ? 1 : 0) - (a.sorts.indexOf('featured') >= 0 ? 1 : 0); } }
        ];

        function renderGamesPage() {
            var pool = GAMES.filter(function (g) {
                if (g.id === 'default' && !currentQuery && currentGenre !== 'Western') return false;
                if (currentGenre !== 'All' && g.genre !== currentGenre) return false;
                if (currentQuery && g.name.toLowerCase().indexOf(currentQuery.toLowerCase()) === -1 && g.creator.toLowerCase().indexOf(currentQuery.toLowerCase()) === -1) return false;
                return true;
            });

            var searchBanner = document.getElementById('games-search-banner');
            if (searchBanner) {
                if (currentQuery) {
                    searchBanner.style.display = 'block';
                    searchBanner.innerHTML = 'Showing results for <span class="search-query-text">"' + currentQuery.replace(/</g, '&lt;') + '"</span> (<a href="games.html" class="text-link">Clear Search</a>)';
                } else {
                    searchBanner.style.display = 'none';
                }
            }

            if (currentSort === 'default' && !currentQuery) {
                wrapper.classList.add('games-lists-multiple');
                wrapper.classList.remove('games-lists-single');
                listsContainer.innerHTML = SORTS.map(function (s, idx) {
                    var list = pool.slice().sort(s.fn);
                    return (
                        '<div class="games-list-container container-' + idx + '" data-sortkey="' + s.key + '">' +
                            '<div class="container-header games-filter-changer" data-seeall="' + s.key + '">' +
                                '<h3>' + s.title + '</h3>' +
                                '<div class="show-in-multiview-mode-only see-all-button btn-fixed-width btn-secondary-xs btn-more">See All</div>' +
                            '</div>' +
                            '<div class="games-list">' +
                                '<div class="show-in-multiview-mode-only">' +
                                    '<div class="horizontally-scrollable">' +
                                        '<ul class="hlist games game-cards">' + list.map(buildGameCardHTML).join('') + '</ul>' +
                                    '</div>' +
                                    '<div class="scroller prev disabled"><div class="arrow"><span class="icon-games-carousel-left"></span></div></div>' +
                                    '<div class="scroller next"><div class="arrow"><span class="icon-games-carousel-right"></span></div></div>' +
                                '</div>' +
                            '</div>' +
                        '</div>'
                    );
                }).join('');
            } else {
                wrapper.classList.remove('games-lists-multiple');
                wrapper.classList.add('games-lists-single');
                var activeSort = SORTS.find(function (s) { return s.key === currentSort; }) || SORTS[0];
                var sorted = pool.slice().sort(activeSort.fn);
                var heading = currentQuery ? 'Search Results (' + sorted.length + ')' : activeSort.title;
                listsContainer.innerHTML =
                    '<div class="games-list-container container-0">' +
                        '<div class="container-header">' +
                            '<h3>' + heading + '</h3>' +
                            (currentSort !== 'default' ? '<a href="#" id="reset-default-sort" class="btn-control-xs btn-more" style="float:right;margin-top:6px;">Back to All Sorts</a>' : '') +
                        '</div>' +
                        '<div class="games-list">' +
                            '<ul class="hlist games game-cards game-cards-grid">' +
                                (sorted.length ? sorted.map(buildGameCardHTML).join('') : '<div class="section-content-off">No games matched your filter.</div>') +
                            '</ul>' +
                        '</div>' +
                    '</div>';
                var resetBtn = document.getElementById('reset-default-sort');
                if (resetBtn) {
                    resetBtn.onclick = function (e) {
                        e.preventDefault();
                        currentSort = 'default';
                        document.querySelector('#SortFilter .rbx-selection-label').textContent = 'Default';
                        renderGamesPage();
                    };
                }
            }

            // Bind See All & horizontal scroller buttons
            listsContainer.querySelectorAll('[data-seeall]').forEach(function (hdr) {
                hdr.onclick = function () {
                    currentSort = hdr.getAttribute('data-seeall');
                    var sObj = SORTS.find(function (s) { return s.key === currentSort; });
                    if (sObj) document.querySelector('#SortFilter .rbx-selection-label').textContent = sObj.title;
                    renderGamesPage();
                };
            });
            listsContainer.querySelectorAll('.games-list-container').forEach(function (row) {
                var scroller = row.querySelector('.horizontally-scrollable');
                var prev = row.querySelector('.scroller.prev');
                var next = row.querySelector('.scroller.next');
                if (!scroller || !prev || !next) return;
                function syncArrows() {
                    prev.classList.toggle('disabled', scroller.scrollLeft <= 4);
                    next.classList.toggle('disabled', scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 4);
                }
                prev.onclick = function () { scroller.scrollBy({ left: -656, behavior: 'smooth' }); setTimeout(syncArrows, 300); };
                next.onclick = function () { scroller.scrollBy({ left: 656, behavior: 'smooth' }); setTimeout(syncArrows, 300); };
                setTimeout(syncArrows, 50);
            });
        }

        // Filter dropdown menus (#SortFilter, #TimeFilter, #GenreFilter)
        document.querySelectorAll('.games-page-filter').forEach(function (fg) {
            var btn = fg.querySelector('.input-dropdown-btn');
            var menu = fg.querySelector('.dropdown-menu');
            var label = fg.querySelector('.rbx-selection-label');
            if (!btn || !menu) return;
            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                var open = menu.style.display === 'block';
                document.querySelectorAll('.games-page-filter .dropdown-menu').forEach(function (m) { m.style.display = 'none'; });
                menu.style.display = open ? 'none' : 'block';
            });
            menu.querySelectorAll('li a').forEach(function (a) {
                a.addEventListener('click', function (e) {
                    e.preventDefault();
                    label.textContent = a.textContent.trim();
                    menu.style.display = 'none';
                    if (fg.id === 'SortFilter') {
                        currentSort = a.parentElement.getAttribute('data-sortkey') || 'default';
                        renderGamesPage();
                    } else if (fg.id === 'GenreFilter') {
                        currentGenre = a.parentElement.getAttribute('data-genre') || 'All';
                        renderGamesPage();
                    }
                });
            });
        });
        document.addEventListener('click', function () {
            document.querySelectorAll('.games-page-filter .dropdown-menu').forEach(function (m) { m.style.display = 'none'; });
        });

        renderGamesPage();
    }

    // === Page Controller 2: Individual Game Detail Page (/games/{id} -> game.html) ===
    if (document.body.getAttribute('data-internal-page-name') === 'GameDetail') {
        var gParams = new URLSearchParams(currentSearch());
        var gid = gParams.get('id') || '189707';
        var game = GAMES.find(function (x) { return x.id === gid; }) || GAMES[0];
        if (gParams.get('playing')) game = Object.assign({}, game, {
            playingStr: gParams.get('playing'),
            up: parseInt(gParams.get('up') || game.up, 10),
            down: parseInt(gParams.get('down') || game.down, 10)
        });

        document.title = game.name + ' - ROBLOX';
        document.getElementById('gd-title').textContent = game.name;
        document.getElementById('gd-title').title = game.name;
        var creatorEl = document.getElementById('gd-creator');
        creatorEl.textContent = game.creator;
        var creatorGroups = {'StyLiS Studios':'1103278', 'berezaa Games™':'1137635'};
        creatorEl.href = creatorGroups[game.creator] ? 'groups.html?gid=' + creatorGroups[game.creator] : 'friends.html?q=' + encodeURIComponent(game.creator);
        document.getElementById('gd-desc').textContent = game.desc;
        document.getElementById('gd-stat-playing').textContent = game.playingStr.replace(' Playing', '');
        document.getElementById('gd-stat-visits').textContent = game.visits;
        document.getElementById('gd-stat-created').textContent = game.created;
        document.getElementById('gd-stat-updated').textContent = game.updated;
        document.getElementById('gd-stat-maxplayers').textContent = game.maxPlayers;
        var genreLink = document.getElementById('gd-stat-genre');
        genreLink.textContent = game.genre;
        genreLink.href = 'games.html?genre=' + encodeURIComponent(game.genre);
        document.getElementById('gd-fav-count').textContent = game.favs;

        // Carousel slides
        var inner = document.getElementById('gd-carousel-inner');
        var slideIdx = 0;
        inner.innerHTML = game.slides.map(function (src, i) {
            return '<div class="item' + (i === 0 ? ' active' : '') + '"><span><img class="carousel-thumb" src="' + src + '" alt="' + game.name + '" /></span></div>';
        }).join('');
        function showSlide(n) {
            var items = inner.querySelectorAll('.item');
            if (!items.length) return;
            slideIdx = (n + items.length) % items.length;
            items.forEach(function (el, idx) { el.classList.toggle('active', idx === slideIdx); });
        }
        document.getElementById('gd-carousel-prev').onclick = function (e) { e.preventDefault(); showSlide(slideIdx - 1); };
        document.getElementById('gd-carousel-next').onclick = function (e) { e.preventDefault(); showSlide(slideIdx + 1); };

        // Play button -> the in-project ROBLOX client
        document.getElementById('MultiplayerVisitButton').onclick = function (e) {
            e.preventDefault();
            var clientUrl = 'client.html?id=' + encodeURIComponent(game.id);
            navigate(clientUrl);
        };

        // Favorite toggle
        var favBtn = document.getElementById('toggle-favorite');
        var favIcon = document.getElementById('favorite-icon');
        favBtn.onclick = function (e) {
            e.preventDefault();
            favIcon.classList.toggle('favorited');
        };
        var followBtn = document.getElementById('toggle-follow');
        var followLbl = document.getElementById('gd-follow-label');
        var followIco = document.getElementById('follow-icon');
        if (followBtn && followLbl) {
            followBtn.onclick = function (e) {
                e.preventDefault();
                var on = followLbl.textContent === 'Following';
                followLbl.textContent = on ? 'Follow' : 'Following';
                followLbl.style.color = on ? '#757575' : '#00A2FF';
                if (followIco) followIco.classList.toggle('following', !on);
            };
        }

        // Voting bar & interactive thumbs up/down
        var upCount = game.up;
        var downCount = game.down;
        var userVote = 0;
        function syncVotes() {
            var tot = upCount + downCount;
            var pct = tot === 0 ? 0 : Math.round((100 * upCount) / tot);
            document.getElementById('gd-vote-pct').style.width = pct + '%';
            document.getElementById('vote-up-text').textContent = fmtNum(upCount);
            document.getElementById('vote-down-text').textContent = fmtNum(downCount);
            document.querySelector('#voting-section .icon-like').classList.toggle('selected', userVote === 1);
            document.querySelector('#voting-section .icon-dislike').classList.toggle('selected', userVote === -1);
        }
        syncVotes();
        document.querySelector('#voting-section .upvote').onclick = function () {
            if (userVote === 1) { upCount--; userVote = 0; }
            else { if (userVote === -1) downCount--; upCount++; userVote = 1; }
            syncVotes();
        };
        document.querySelector('#voting-section .downvote').onclick = function () {
            if (userVote === -1) { downCount--; userVote = 0; }
            else { if (userVote === 1) upCount--; downCount++; userVote = -1; }
            syncVotes();
        };

        // Horizontal tabs (About / Store / Leaderboards / Servers)
        document.querySelectorAll('#horizontal-tabs .rbx-tab').forEach(function (tab) {
            tab.addEventListener('click', function (e) {
                e.preventDefault();
                var target = tab.querySelector('a').getAttribute('href').replace('#', '');
                document.querySelectorAll('#horizontal-tabs .rbx-tab').forEach(function (t) { t.classList.remove('active'); });
                document.querySelectorAll('.rbx-tab-content > .tab-pane').forEach(function (p) { p.classList.remove('active'); });
                tab.classList.add('active');
                var pane = document.getElementById(target);
                if (pane) pane.classList.add('active');
            });
        });

        // Store Pass / Gear Buy buttons
        document.querySelectorAll('.PurchaseButton').forEach(function (btn) {
            var pass = {type:'pass', id:game.id + '|' + btn.getAttribute('data-item-name'), gameId:game.id,
                name:btn.getAttribute('data-item-name'), price:parseInt(btn.getAttribute('data-expected-price'), 10),
                thumb:btn.getAttribute('data-item-thumb')};
            var previous = readJSON('rbx_gamepasses', []);
            if (Array.isArray(previous) && previous.some(function (p) { return p.id === pass.id; })) {
                btn.parentElement.innerHTML = '<h5>Owned</h5>'; return;
            }
            btn.addEventListener('click', function (e) {
                e.preventDefault();
                openPurchaseModal({
                    name: pass.name, price: pass.price, creator: game.creator, thumb: pass.thumb,
                    onBought: function () {
                        var passes = readJSON('rbx_gamepasses', []); if (!Array.isArray(passes)) passes = [];
                        if (!passes.some(function (p) { return p.id === pass.id; })) passes.push(pass);
                        writeJSON('rbx_gamepasses', passes); addReceipt(pass);
                        btn.parentElement.innerHTML = '<h5>Owned</h5>';
                    }
                });
            });
        });

        // Server Join buttons
        document.querySelectorAll('.rbx-game-server-join').forEach(function (jb) {
            jb.addEventListener('click', function (e) {
                e.preventDefault();
                var clientUrl = 'client.html?id=' + encodeURIComponent(game.id);
                navigate(clientUrl);
            });
        });

        // Recommended Games row
        var recEl = document.getElementById('gd-recommended-list');
        if (recEl) {
            var recs = GAMES.filter(function (x) { return x.id !== game.id && x.id !== 'default'; }).slice(0, 6);
            recEl.innerHTML = recs.map(buildGameCardHTML).join('');
        }
    }

    // === Page Controller 3: Catalog Page (/catalog -> catalog.html) ===
    if (document.body.getAttribute('data-internal-page-name') === 'Catalog') {
        var cParams = new URLSearchParams(currentSearch());
        var state = {
            category: cParams.get('cat') || 'Featured',
            subcategory: '',
            genre: 'All',
            creator: 'All',
            priceMode: 'any',
            minPrice: null,
            maxPrice: null,
            sort: 'Relevance',
            keyword: (cParams.get('q') || '').trim()
        };
        if (state.keyword) {
            state.category = 'All Categories';
            if (searchInput) searchInput.value = state.keyword;
            var catInput = document.getElementById('catalog-keyword-input');
            if (catInput) catInput.value = state.keyword;
        }

        function renderCatalogCard(it) {
            var statusHtml = '';
            if (it.status === 'new') {
                statusHtml = '<div class="asset-status-icon has-text status-new"><span>NEW</span></div>';
            } else if (it.status === 'sale') {
                statusHtml = '<div class="asset-status-icon has-text status-sale"><span>SALE</span></div>';
            }
            var restrictHtml = it.restriction
                ? '<span class="icon-' + it.restriction + '-label"></span>'
                : '';
            var remHtml = it.remaining
                ? '<div class="text-overflow item-card-label">Remaining: <span>' + fmtNum(it.remaining) + '</span></div>'
                : '';
            var wasHtml = it.wasPrice
                ? '<div class="text-overflow item-card-label">Was <span class="icon-robux-gray"></span> <span class="strike-through">' + fmtNum(it.wasPrice) + '</span></div>'
                : '';
            var priceHtml = ownsItem(it.id) ? '<span class="text-label">Owned</span>' : (it.price > 0
                ? '<span class="icon icon-robux"></span> <span class="text-robux">' + fmtNum(it.price) + '</span>'
                : '<span class="text-label text-robux">' + (it.noPriceText || 'Free') + '</span>');

            return (
                '<li class="list-item item-card">' +
                    '<a href="#item-' + it.id + '" class="item-card-container" data-item-id="' + it.id + '">' +
                        statusHtml +
                        '<div class="item-card-link">' +
                            '<div class="item-card-thumb-container">' +
                                '<img class="item-card-thumb" src="' + asset('images/Thumbnails/catalog/item_' + it.id + '.png') + '" alt="' + it.name + '" />' +
                                restrictHtml +
                            '</div>' +
                        '</div>' +
                        '<div class="item-card-caption">' +
                            '<div class="item-card-name-link">' +
                                '<div class="text-overflow item-card-name" title="' + it.name + '">' + it.name + '</div>' +
                            '</div>' +
                            '<div class="text-secondary">' +
                                remHtml +
                                wasHtml +
                                '<div class="text-overflow item-card-label">By <span class="text-link creator-name">' + it.creator + '</span><span class="text-link mobile-creator-name">' + it.creator + '</span></div>' +
                            '</div>' +
                            '<div class="text-overflow item-card-price margin-top-none">' + priceHtml + '</div>' +
                        '</div>' +
                    '</a>' +
                '</li>'
            );
        }

        function renderCatalog() {
            var isSplash = (state.category === 'Featured' && !state.subcategory && !state.keyword && state.genre === 'All' && state.priceMode === 'any');
            var catContent = document.getElementById('catalog-content');
            catContent.classList.toggle('splash', isSplash);
            document.getElementById('cat-featured-heading').style.display = isSplash ? 'block' : 'none';
            document.getElementById('cat-breadcrumbs-wrap').style.display = isSplash ? 'none' : 'block';
            document.getElementById('cat-filters-wrap').style.display = isSplash ? 'none' : 'block';
            document.getElementById('cat-view-all-btn').style.display = isSplash ? 'block' : 'none';

            var items = CATALOG_ITEMS.filter(function (it) {
                if (state.category === 'Featured' && !it.featured) return false;
                if (state.category !== 'Featured' && state.category !== 'All Categories' && it.cat !== state.category) return false;
                if (state.subcategory && it.sub !== state.subcategory) return false;
                if (state.genre !== 'All' && it.genre !== state.genre && it.genre !== 'All') return false;
                if (state.priceMode === 'free' && it.price !== 0) return false;
                if (state.priceMode === 'range') {
                    if (state.minPrice !== null && it.price < state.minPrice) return false;
                    if (state.maxPrice !== null && it.price > state.maxPrice) return false;
                }
                if (state.keyword && it.name.toLowerCase().indexOf(state.keyword.toLowerCase()) === -1) return false;
                return true;
            });

            if (state.sort === 'Most Favorited') items.sort(function (a, b) { return b.favs - a.favs; });
            else if (state.sort === 'Price (High to Low)') items.sort(function (a, b) { return b.price - a.price; });
            else if (state.sort === 'Price (Low to High)') items.sort(function (a, b) { return a.price - b.price; });

            var grid = document.getElementById('catalog-results-grid');
            var emptyMsg = document.getElementById('catalog-no-results');
            grid.innerHTML = items.map(renderCatalogCard).join('');
            emptyMsg.style.display = items.length === 0 ? 'block' : 'none';

            // Update breadcrumbs & counts
            document.getElementById('cat-bc-main').textContent = state.category;
            var bcSubWrap = document.getElementById('cat-bc-sub-wrap');
            if (state.subcategory) {
                bcSubWrap.style.display = 'inline';
                document.getElementById('cat-bc-sub').textContent = state.subcategory;
            } else {
                bcSubWrap.style.display = 'none';
            }
            document.getElementById('cat-count-range').textContent = items.length ? ('1 - ' + items.length) : '0';
            document.getElementById('cat-count-total').textContent = 'of ' + items.length + ' results';
            document.getElementById('cat-dropdown-label').textContent = state.category;

            // Highlight active sidebar link
            document.querySelectorAll('#search-options .menu-link').forEach(function (a) {
                var c = a.getAttribute('data-cat');
                var s = a.getAttribute('data-sub') || '';
                a.classList.toggle('active', c === state.category && s === state.subcategory);
            });

            // Bind item card clicks -> Purchase Modal!
            grid.querySelectorAll('[data-item-id]').forEach(function (card) {
                card.onclick = function (e) {
                    e.preventDefault();
                    var id = parseInt(card.getAttribute('data-item-id'), 10);
                    var item = CATALOG_ITEMS.find(function (x) { return x.id === id; });
                    if (!item) return;
                    if (ownsItem(item.id)) {
                        showDialog('Item Owned', '<img src="' + asset('images/Thumbnails/catalog/item_' + item.id + '.png') + '" alt="" style="width:110px;height:110px;"><p>You already own <strong>' + escapeHTML(item.name) + '</strong>.</p>',
                            '<a href="avatar.html?item=' + item.id + '" class="btn-primary-md">Wear</a><a href="inventory.html?q=' + encodeURIComponent(item.name) + '" class="btn-control-md">Inventory</a>');
                        return;
                    }
                    openPurchaseModal({
                        name: item.name,
                        price: item.price,
                        creator: item.creator,
                        thumb: asset('images/Thumbnails/catalog/item_' + item.id + '.png'),
                        onBought: function () { addOwnedItem(item.id); addReceipt(item); renderCatalog(); }
                    });
                };
            });
        }

        // Sidebar category & accordion clicks
        document.querySelectorAll('#search-options [data-cat]').forEach(function (link) {
            link.addEventListener('click', function (e) {
                e.preventDefault();
                var c = link.getAttribute('data-cat');
                var s = link.getAttribute('data-sub') || '';
                var targetAcc = link.getAttribute('data-target');
                if (targetAcc) {
                    var pane = document.querySelector(targetAcc);
                    if (pane) {
                        var open = pane.classList.toggle('in');
                        var icon = link.querySelector('.toggle-submenu');
                        if (icon) icon.className = (open ? 'icon-minus' : 'icon-plus') + ' toggle-submenu';
                    }
                }
                state.category = c;
                state.subcategory = s;
                renderCatalog();
            });
        });

        // View All Featured Items button
        document.getElementById('cat-view-all-btn').onclick = function () {
            state.category = 'All Categories';
            state.subcategory = '';
            renderCatalog();
        };

        // Catalog search bar & dropdowns
        var catKw = document.getElementById('catalog-keyword-input');
        var catSearchBtn = document.getElementById('catalog-search-submit');
        if (catKw && catSearchBtn) {
            function runCatSearch(e) {
                if (e) e.preventDefault();
                state.keyword = catKw.value.trim();
                if (state.keyword && state.category === 'Featured') state.category = 'All Categories';
                renderCatalog();
            }
            catSearchBtn.onclick = runCatSearch;
            catKw.addEventListener('keydown', function (e) { if (e.key === 'Enter') runCatSearch(e); });
        }

        // Category & Sort dropdown buttons inside Catalog
        document.querySelectorAll('.catalog-container [data-cat-dropdown]').forEach(function (wrap) {
            var btn = wrap.querySelector('.input-dropdown-btn');
            var menu = wrap.querySelector('.dropdown-menu');
            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                var open = menu.style.display === 'block';
                document.querySelectorAll('.catalog-container .dropdown-menu').forEach(function (m) { m.style.display = 'none'; });
                menu.style.display = open ? 'none' : 'block';
            });
            menu.querySelectorAll('a').forEach(function (a) {
                a.addEventListener('click', function (e) {
                    e.preventDefault();
                    menu.style.display = 'none';
                    if (wrap.getAttribute('data-cat-dropdown') === 'category') {
                        state.category = a.getAttribute('data-val');
                        state.subcategory = '';
                    } else if (wrap.getAttribute('data-cat-dropdown') === 'sort') {
                        state.sort = a.getAttribute('data-val');
                        document.getElementById('cat-sort-label').textContent = state.sort;
                    }
                    renderCatalog();
                });
            });
        });
        document.addEventListener('click', function () {
            document.querySelectorAll('.catalog-container .dropdown-menu').forEach(function (m) { m.style.display = 'none'; });
        });

        // Genre & Price filters
        document.querySelectorAll('input[name="cat-genre"]').forEach(function (chk) {
            chk.addEventListener('change', function () {
                var checked = Array.from(document.querySelectorAll('input[name="cat-genre"]:checked')).map(function (c) { return c.value; });
                state.genre = checked.length === 1 ? checked[0] : 'All';
                renderCatalog();
            });
        });
        var clearGenresBtn = document.getElementById('cat-clear-genres');
        if (clearGenresBtn) {
            clearGenresBtn.onclick = function (e) {
                e.preventDefault();
                document.querySelectorAll('input[name="cat-genre"]').forEach(function (c) { c.checked = false; });
                state.genre = 'All';
                renderCatalog();
            };
        }
        document.querySelectorAll('input[name="radio-price"]').forEach(function (rad) {
            rad.addEventListener('change', function () {
                state.priceMode = rad.value;
                renderCatalog();
            });
        });
        var priceGo = document.getElementById('cat-price-go');
        if (priceGo) {
            priceGo.onclick = function (e) {
                e.preventDefault();
                document.getElementById('radio-price-range').checked = true;
                state.priceMode = 'range';
                var mn = document.getElementById('cat-min-price').value;
                var mx = document.getElementById('cat-max-price').value;
                state.minPrice = mn !== '' ? parseInt(mn, 10) : null;
                state.maxPrice = mx !== '' ? parseInt(mx, 10) : null;
                renderCatalog();
            };
        }

        renderCatalog();
    }
    if (window.RBX_ARCHIVE.initAdditionalPage) window.RBX_ARCHIVE.initAdditionalPage();
    };
    window.RBX_ARCHIVE.initPage = window.__runPageControllers;
    window.__runPageControllers();
})();
