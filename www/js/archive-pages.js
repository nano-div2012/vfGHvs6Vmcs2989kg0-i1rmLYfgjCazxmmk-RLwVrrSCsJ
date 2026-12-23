/* Controllers for the archived 2016–2017 page templates.
   The historical site depended on retired Roblox services; these small local
   controllers supply a browser-tab demo in their place. */
(function () {
    'use strict';
    var A = window.RBX_ARCHIVE;
    if (!A) return;
    var E = A.escapeHTML, asset = A.asset, $ = function (id) { return document.getElementById(id); };
    function params() { return new URLSearchParams(A.currentSearch()); }
    function write(key, value) { A.writeJSON(key, value); }
    function thumb(item) { return asset('images/Thumbnails/catalog/item_' + item.id + '.png'); }
    function show(el, yes) { if (el) el.style.display = yes ? '' : 'none'; }
    function itemCategory(item) {
        if (item.sub === 'Hats') return 'Hats';
        if (item.sub === 'Hair') return 'Hair';
        if (item.sub === 'Face') return 'Face Accessories';
        if (item.sub === 'Faces') return 'Faces';
        if (item.cat === 'Clothing') return item.sub;
        if (item.cat === 'Gear') return 'Gear';
        return item.sub || item.cat;
    }
    var EXTRA_ITEMS = [
        {id: 144075659, name: 'Smile', creator: 'ROBLOX', price: 0, cat: 'Body Parts', sub: 'Faces'},
        {id: 144076436, name: 'Blue Roblox Shirt', creator: 'ROBLOX', price: 0, cat: 'Clothing', sub: 'Shirts'},
        {id: 144076512, name: 'Red Roblox Pants', creator: 'ROBLOX', price: 0, cat: 'Clothing', sub: 'Pants'}
    ];
    var ALL_ITEMS = A.CATALOG_ITEMS.concat(EXTRA_ITEMS);
    function itemById(id) { return ALL_ITEMS.find(function (it) { return Number(it.id) === Number(id); }); }
    function ownedItems() { return A.getOwnedItems().map(itemById).filter(Boolean); }
    function itemCard(it, opts) {
        opts = opts || {};
        var attr = opts.wear ? 'href="#wear-' + it.id + '" data-wear="' + it.id + '"' :
            'href="' + (itemCategory(it) === 'Gear' ? 'catalog.html?q=' + encodeURIComponent(it.name) : 'avatar.html?item=' + it.id) + '"';
        var active = opts.selected ? ' archive-item-selected' : '';
        var caption = opts.recommend ? '<span class="text-robux">' + (it.price ? 'R$ ' + A.fmtNum(it.price) : 'Free') + '</span>' :
            (opts.wear ? '<span class="text-label">' + (opts.selected ? 'Wearing' : '') + '</span>' : '<span class="text-label">By ' + E(it.creator || 'ROBLOX') + '</span>');
        return '<li class="list-item item-card' + active + '"><a class="item-card-container" ' + attr + ' title="' + E(it.name) + '">' +
            '<div class="item-card-link"><div class="item-card-thumb-container"><img class="item-card-thumb" src="' + thumb(it) + '" alt="' + E(it.name) + '">' +
            (opts.selected ? '<span class="archive-worn-check" aria-label="Wearing">✓</span>' : '') + '</div></div>' +
            '<div class="item-card-caption"><div class="text-overflow item-card-name">' + E(it.name) + '</div><div class="item-card-label small">' + caption + '</div></div></a></li>';
    }
    function recommendationCards(list) {
        return list.map(function (it) {
            return '<li class="list-item item-card"><a class="item-card-container" href="catalog.html?q=' + encodeURIComponent(it.name) + '">' +
                '<div class="item-card-link"><div class="item-card-thumb-container"><img class="item-card-thumb" src="' + thumb(it) + '" alt="' + E(it.name) + '"></div></div>' +
                '<div class="item-card-caption"><div class="text-overflow item-card-name">' + E(it.name) + '</div><div class="item-card-price text-robux">' + (it.price ? 'R$ ' + A.fmtNum(it.price) : 'Free') + '</div></div></a></li>';
        }).join('');
    }
    function recommended() { return A.CATALOG_ITEMS.filter(function (x) { return !A.ownsItem(x.id); }).slice(0, 5); }
    function notice(title, message) { A.showDialog(title, '<p>' + E(message) + '</p>'); }

    // Common people dataset, using Roblox-hosted thumbnails saved alongside the archive.
    var PEOPLE = [
        {id:'1', name:'ROBLOX', body:'user_1_body.png', head:'user_1_head.png', status:'online'},
        {id:'156', name:'builderman', body:'user_156_body.png', head:'user_156_head.png', status:'online'},
        {id:'261', name:'Shedletsky', body:'user_261_body.png', head:'user_261_head.png', status:'online'},
        {id:'80254', name:'Stickmasterluke', body:'user_80254_body.png', head:'user_80254_head.png', status:'game', game:'189707'},
        {id:'504316', name:'BrightEyes', body:'user_504316_body.png', head:'user_504316_head.png', status:'offline'},
        {id:'691357', name:'kitty774', body:'user_691357_body.png', head:'user_691357_head.png', status:'online'},
        {id:'15960607', name:'martingood', body:'user_15960607_body.png', head:'user_15960607_head.png', status:'game', game:'192800'},
        {id:'295182', name:'Maxa12', body:'user_295182_body.png', head:'user_295182_head.png', status:'online'},
        {id:'19660829', name:'gracie2539', body:'user_19660829_body.png', head:'user_19660829_head.png', status:'offline'},
        {id:'2231221', name:'TheGamer101', body:'user_2231221_body.png', head:'user_2231221_head.png', status:'offline'}
    ];
    ['Aesthetical','Nikilis','Dued1','Tim7775','Cindering','Den_S','Vurse','TypicalType','Polyhex','asimo3089','berezaa'].forEach(function(name) {
        PEOPLE.push({id:'user-' + name.toLowerCase(), name:name, status:'offline'});
    });
    function person(id) { return PEOPLE.find(function (p) { return String(p.id) === String(id); }); }
    function personImage(p, type) {
        return p && p[type] ? asset('images/Thumbnails/avatars/' + p[type]) : asset('images/Thumbnails/avatars/placeholder.svg');
    }

    var BODY_PARTS = ['Head','Torso','Left Arm','Right Arm','Left Leg','Right Leg'];
    // Populated from Roblox's published avatar-rules palette.
    var BASIC_COLORS = [{"name":"Dark taupe","hexColor":"#5A4C42"},{"name":"Brown","hexColor":"#7C5C46"},{"name":"Linen","hexColor":"#AF9483"},{"name":"Nougat","hexColor":"#CC8E69"},{"name":"Light orange","hexColor":"#EAB892"},{"name":"Dirt brown","hexColor":"#564236"},{"name":"Reddish brown","hexColor":"#694028"},{"name":"Cork","hexColor":"#BC9B5D"},{"name":"Burlap","hexColor":"#C7AC78"},{"name":"Brick yellow","hexColor":"#D7C59A"},{"name":"Sand red","hexColor":"#957977"},{"name":"Dusty Rose","hexColor":"#A34B4B"},{"name":"Medium red","hexColor":"#DA867A"},{"name":"Pastel orange","hexColor":"#FFC9C9"},{"name":"Carnation pink","hexColor":"#FF98DC"},{"name":"Sand blue","hexColor":"#74869D"},{"name":"Steel blue","hexColor":"#527CAE"},{"name":"Pastel Blue","hexColor":"#80BBDC"},{"name":"Pastel violet","hexColor":"#B1A7FF"},{"name":"Lilac","hexColor":"#A75E9B"},{"name":"Bright bluish green","hexColor":"#008F9C"},{"name":"Shamrock","hexColor":"#5B9A4C"},{"name":"Moss","hexColor":"#7C9C6B"},{"name":"Medium green","hexColor":"#A1C48C"},{"name":"Br. yellowish orange","hexColor":"#E29B40"},{"name":"Bright yellow","hexColor":"#F5CD30"},{"name":"Daisy orange","hexColor":"#F8D96D"},{"name":"Dark stone grey","hexColor":"#635F62"},{"name":"Mid gray","hexColor":"#CDCDCD"},{"name":"Institutional white","hexColor":"#F8F8F8"}];
    var ADVANCED_COLORS = [{"name":"Dirt brown","hexColor":"#564236"},{"name":"Reddish brown","hexColor":"#694028"},{"name":"Brown","hexColor":"#7C5C46"},{"name":"Sand red","hexColor":"#957977"},{"name":"Linen","hexColor":"#AF9483"},{"name":"Burlap","hexColor":"#C7AC78"},{"name":"Brick yellow","hexColor":"#D7C59A"},{"name":"Medium red","hexColor":"#DA867A"},{"name":"Dusty Rose","hexColor":"#A34B4B"},{"name":"CGA brown","hexColor":"#AA5500"},{"name":"Dark orange","hexColor":"#A05F35"},{"name":"Nougat","hexColor":"#CC8E69"},{"name":"Light orange","hexColor":"#EAB892"},{"name":"Pastel brown","hexColor":"#FFCC99"},{"name":"Neon orange","hexColor":"#D5733D"},{"name":"Bright orange","hexColor":"#DA8541"},{"name":"Br. yellowish orange","hexColor":"#E29B40"},{"name":"Deep orange","hexColor":"#FFAF00"},{"name":"Bright yellow","hexColor":"#F5CD30"},{"name":"Daisy orange","hexColor":"#F8D96D"},{"name":"Cool yellow","hexColor":"#FDEA8D"},{"name":"Earth green","hexColor":"#27462D"},{"name":"Camo","hexColor":"#3A7D15"},{"name":"Dark green","hexColor":"#287F47"},{"name":"Bright green","hexColor":"#4B974B"},{"name":"Shamrock","hexColor":"#5B9A4C"},{"name":"Moss","hexColor":"#7C9C6B"},{"name":"Br. yellowish green","hexColor":"#A4BD47"},{"name":"Navy blue","hexColor":"#002060"},{"name":"Deep blue","hexColor":"#2154B9"},{"name":"Really blue","hexColor":"#0000FF"},{"name":"Bright blue","hexColor":"#0D69AC"},{"name":"Steel blue","hexColor":"#527CAE"},{"name":"Medium blue","hexColor":"#6E99CA"},{"name":"Light blue","hexColor":"#B4D2E4"},{"name":"Bright bluish green","hexColor":"#008F9C"},{"name":"Teal","hexColor":"#12EED4"},{"name":"Pastel blue-green","hexColor":"#9FF3E9"},{"name":"Toothpaste","hexColor":"#00FFFF"},{"name":"Cyan","hexColor":"#04AFEC"},{"name":"Pastel Blue","hexColor":"#80BBDC"},{"name":"Pastel light blue","hexColor":"#AFDDFF"},{"name":"Bright violet","hexColor":"#6B327C"},{"name":"Lavender","hexColor":"#8C5B9F"},{"name":"Lilac","hexColor":"#A75E9B"},{"name":"Magenta","hexColor":"#AA00AA"},{"name":"Royal purple","hexColor":"#6225D1"},{"name":"Alder","hexColor":"#B480FF"},{"name":"Pastel violet","hexColor":"#B1A7FF"},{"name":"Bright red","hexColor":"#C4281C"},{"name":"Really red","hexColor":"#FF0000"},{"name":"Hot pink","hexColor":"#FF00BF"},{"name":"Pink","hexColor":"#FF66CC"},{"name":"Carnation pink","hexColor":"#FF98DC"},{"name":"Light reddish violet","hexColor":"#E8BAC8"},{"name":"Pastel orange","hexColor":"#FFC9C9"},{"name":"Dark taupe","hexColor":"#5A4C42"},{"name":"Cork","hexColor":"#BC9B5D"},{"name":"Olive","hexColor":"#C1BE42"},{"name":"Medium green","hexColor":"#A1C48C"},{"name":"Grime","hexColor":"#7F8E64"},{"name":"Sand green","hexColor":"#789082"},{"name":"Sand blue","hexColor":"#74869D"},{"name":"Lime green","hexColor":"#00FF00"},{"name":"Pastel green","hexColor":"#CCFFCC"},{"name":"New Yeller","hexColor":"#FFFF00"},{"name":"Pastel yellow","hexColor":"#FFFFCC"},{"name":"Really black","hexColor":"#111111"},{"name":"Black","hexColor":"#1B2A35"},{"name":"Dark stone grey","hexColor":"#635F62"},{"name":"Medium stone grey","hexColor":"#A3A2A5"},{"name":"Mid gray","hexColor":"#CDCDCD"},{"name":"Light stone grey","hexColor":"#E5E4DF"},{"name":"White","hexColor":"#F2F3F3"},{"name":"Institutional white","hexColor":"#F8F8F8"}];
    var DEFAULT_AVATAR = {
        rig: 'R6', worn: [1028606, 144076358, 144076760, 144075659], color: '#F5CD30',
        bodyColors: {}, scales: {height:100, width:100, head:100, prop:0}
    };
    function avatarState() {
        var v = A.readJSON('rbx_avatar_state', DEFAULT_AVATAR);
        if (!v || !Array.isArray(v.worn)) v = JSON.parse(JSON.stringify(DEFAULT_AVATAR));
        v.worn = Array.from(new Set(v.worn.map(Number))).filter(function (id) { return A.ownsItem(id) && !!itemById(id); });
        v.scales = Object.assign({}, DEFAULT_AVATAR.scales, v.scales || {});
        v.bodyColors = v.bodyColors || {};
        return v;
    }
    function saveAvatar(v) { write('rbx_avatar_state', v); }
    function equip(v, it, toggle) {
        if (!it || !A.ownsItem(it.id)) return false;
        var id = Number(it.id), idx = v.worn.indexOf(id), cat = itemCategory(it);
        if (idx !== -1) { if (toggle) v.worn.splice(idx, 1); return true; }
        if (cat === 'Gear') return false;
        if (cat === 'Hats' || cat === 'Hair' || cat === 'Face Accessories') {
            var accessories = v.worn.map(itemById).filter(function (x) { return x && ['Hats','Hair','Face Accessories'].indexOf(itemCategory(x)) >= 0; });
            if (accessories.length >= 3) return false;
        } else {
            v.worn = v.worn.filter(function (old) { var other = itemById(old); return !other || itemCategory(other) !== cat; });
        }
        v.worn.push(id); return true;
    }

    function initAvatar() {
        var v = avatarState(), q = params(), tab = 'Recent', sub = 'All', submenuOpen = false;
        var menus = {
            Recent:['All'], Clothing:['Hats','Hair','Face Accessories','Shirts','Pants','T-Shirts','Gear'],
            Body:['Faces','Skin Tone','Heads','Packages'], Animations:['Idle','Walk','Run','Jump','Fall','Swim','Climb'], Outfits:[]
        };
        var initialItem = itemById(q.get('item'));
        if (initialItem && A.ownsItem(initialItem.id)) { equip(v, initialItem, false); saveAvatar(v); }
        function syncPreview() {
            $('radio-R6').checked = v.rig === 'R6'; $('radio-R15').checked = v.rig !== 'R6';
            ['height','width','head','prop'].forEach(function (k) {
                $('scale-in-' + k).value = v.scales[k]; $('scale-lbl-' + k).textContent = v.scales[k] + '%';
                $('scale-in-' + k).disabled = v.rig === 'R6';
            });
            $('avatar-scale-sliders').classList.toggle('archive-disabled', v.rig === 'R6');
            // Use the catalog's avatar render for worn clothing and faces, with the local avatar render as the base.
            var visualItem = v.worn.map(itemById).filter(Boolean).find(function (it) { return itemCategory(it) === 'Clothing' || itemCategory(it) === 'Faces'; });
            $('avatar-main-render').src = visualItem ? thumb(visualItem) : asset('images/Thumbnails/avatars/' + (v.worn.indexOf(1028606) >= 0 ? 'avatar352_classic_cap.png' : 'avatar352_classic.png'));
            $('avatar-main-render').style.transform = 'scale(' + (v.scales.width / 100) + ',' + (v.scales.height / 100) + ')';
            window.__avatarPreviewState = JSON.parse(JSON.stringify(v));
            window.dispatchEvent(new CustomEvent('avatar-render:update', {detail: window.__avatarPreviewState}));
            var wornHats = v.worn.map(itemById).filter(function (it) { return it && ['Hats','Hair','Face Accessories'].indexOf(itemCategory(it)) !== -1; });
            document.querySelectorAll('#avatar-hat-slots [data-slot-idx]').forEach(function (slot, i) {
                slot.innerHTML = wornHats[i] ? '<img src="' + thumb(wornHats[i]) + '" alt="' + E(wornHats[i].name) + '" title="Remove ' + E(wornHats[i].name) + '" data-remove-hat="' + wornHats[i].id + '">' : '';
            });
            var badge = $('avatar-skin-badge');
            badge.style.display = v.color && v.color !== DEFAULT_AVATAR.color ? 'block' : 'none';
            badge.textContent = 'Skin tone ' + (v.color || DEFAULT_AVATAR.color);
            badge.style.borderLeft = '8px solid ' + (v.color || DEFAULT_AVATAR.color);
        }
        function renderWornItems() {
            var items = v.worn.map(itemById).filter(function (it) { return it && A.ownsItem(it.id); });
            $('avatar-worn-items').innerHTML = items.length ? items.map(function (it) {
                return '<button type="button" class="avatar-worn-item" data-remove-worn="' + it.id + '" title="Remove ' + E(it.name) + '"><img src="' + thumb(it) + '" alt=""><span>' + E(it.name) + '</span></button>';
            }).join('') : '<span class="avatar-worn-empty">Nothing selected</span>';
        }
        function renderMenu() {
            document.querySelectorAll('#avatar-tab-wrapper [data-av-tab]').forEach(function (el) { el.classList.toggle('active', el.dataset.avTab === tab); });
            var menu = $('avatar-submenu');
            menu.innerHTML = '<ul class="hlist">' + (menus[tab] || []).map(function (name) {
                return '<li data-av-sub="' + E(name) + '"' + (name === sub ? ' class="active"' : '') + '>' + E(name) + '</li>';
            }).join('') + '</ul><div style="clear:both"></div>';
            menu.style.display = submenuOpen && (menus[tab] || []).length > 1 ? 'block' : 'none';
        }
        function renderColors() {
            $('avatar-bodycolors-grid').innerHTML = BASIC_COLORS.map(function (c) {
                return '<button type="button" class="color-dot' + (c.hexColor.toUpperCase() === String(v.color).toUpperCase() ? ' active' : '') + '" data-body-color="' + c.hexColor + '" title="' + E(c.name) + '" aria-label="' + E(c.name) + '" style="background-color:' + c.hexColor + '"></button>';
            }).join('');
        }
        function renderOutfits() {
            var outfits = A.readJSON('rbx_outfits', []);
            if (!Array.isArray(outfits)) outfits = [];
            $('avatar-items-grid').innerHTML = outfits.map(function (o) {
                return '<li class="list-item item-card"><div class="item-card-container archive-outfit-card"><button type="button" class="archive-outfit-select" data-outfit-id="' + E(o.id) + '"><img class="item-card-thumb" src="' + asset('images/Thumbnails/avatars/' + (o.avatar && o.avatar.worn && o.avatar.worn.indexOf(1028606) >= 0 ? 'avatar352_classic_cap.png' : 'avatar352_classic.png')) + '" alt=""><span class="item-card-name">' + E(o.name) + '</span></button><button type="button" class="archive-outfit-delete" data-delete-outfit="' + E(o.id) + '" aria-label="Delete ' + E(o.name) + '">×</button></div></li>';
            }).join('');
            show($('avatar-empty-msg'), !outfits.length);
            $('avatar-empty-msg').textContent = 'You have not created any outfits yet.';
        }
        function render() {
            renderMenu(); syncPreview(); renderWornItems();
            $('av-bc-tab').textContent = tab; $('av-bc-menu').textContent = sub;
            $('av-bc-arrow').style.display = tab === 'Outfits' ? 'none' : '';
            $('av-bc-menu').style.display = tab === 'Outfits' ? 'none' : '';
            show($('avatar-outfits-bar'), tab === 'Outfits');
            var colors = tab === 'Body' && sub === 'Skin Tone';
            $('bodyColors').classList.toggle('active', colors);
            $('avatar-items-pane').classList.toggle('active', !colors);
            $('avatar-adv-acc-btn').style.display = tab === 'Clothing' && ['Hats','Hair','Face Accessories'].indexOf(sub) >= 0 ? '' : 'none';
            if (colors) { renderColors(); show($('avatar-empty-msg'), false); return; }
            if (tab === 'Outfits') { renderOutfits(); return; }
            var items = ownedItems().filter(function (it) {
                if (tab === 'Recent' && sub === 'All') return itemCategory(it) !== 'Gear';
                return itemCategory(it) === sub;
            });
            $('avatar-items-grid').innerHTML = items.map(function (it) { return itemCard(it, {wear:true, selected:v.worn.indexOf(Number(it.id)) >= 0}); }).join('');
            $('avatar-empty-msg').textContent = "You don't have any items in this category yet.";
            show($('avatar-empty-msg'), !items.length);
        }
        $('avatar-rec-grid').innerHTML = recommendationCards(recommended());
        $('avatar-tab-wrapper').onclick = function (e) {
            var main = e.target.closest('[data-av-tab]');
            if (main) {
                var chosen = main.dataset.avTab;
                submenuOpen = chosen === tab ? !submenuOpen : true;
                tab = chosen; sub = (menus[tab] || [])[0] || 'All'; render(); return;
            }
            var second = e.target.closest('[data-av-sub]');
            if (second) { sub = second.dataset.avSub; submenuOpen = false; render(); }
        };
        $('avatar-items-grid').onclick = function (e) {
            var wear = e.target.closest('[data-wear]');
            if (wear) {
                e.preventDefault(); var it = itemById(wear.dataset.wear);
                if (!it || !equip(v, it, true)) { notice('Avatar Editor', 'You can wear up to three accessories at once. Remove one before adding another.'); return; }
                saveAvatar(v); render(); return;
            }
            var load = e.target.closest('[data-outfit-id]');
            if (load) {
                var outfits = A.readJSON('rbx_outfits', []), outfit = outfits.find(function (x) { return x.id === load.dataset.outfitId; });
                if (outfit && outfit.avatar) { v = outfit.avatar; saveAvatar(v); render(); }
                return;
            }
            var del = e.target.closest('[data-delete-outfit]');
            if (del) { write('rbx_outfits', A.readJSON('rbx_outfits', []).filter(function (x) { return x.id !== del.dataset.deleteOutfit; })); render(); }
        };
        $('avatar-hat-slots').onclick = function (e) {
            var el = e.target.closest('[data-remove-hat]'); if (!el) return;
            v.worn = v.worn.filter(function (id) { return Number(id) !== Number(el.dataset.removeHat); }); saveAvatar(v); render();
        };
        $('avatar-worn-items').onclick = function (e) {
            var button = e.target.closest('[data-remove-worn]'); if (!button) return;
            var id = Number(button.dataset.removeWorn);
            v.worn = v.worn.filter(function (wornId) { return Number(wornId) !== id; });
            saveAvatar(v); render();
        };
        ['R6','R15'].forEach(function (rig) { $('radio-' + rig).onchange = function () { v.rig = rig; saveAvatar(v); syncPreview(); }; });
        ['height','width','head','prop'].forEach(function (k) {
            $('scale-in-' + k).oninput = function () { v.scales[k] = Number(this.value); saveAvatar(v); syncPreview(); };
        });
        $('avatar-redraw-btn').onclick = function () { syncPreview(); $('avatar-redraw-status').textContent = 'Avatar refreshed.'; };
        $('avatar-toggle-3d').onclick = function () { notice('3D Preview', 'The original Roblox 3D renderer is not available in this offline recreation. Your saved selections are shown in the editor.'); };
        $('avatar-adv-acc-btn').onclick = function (e) { e.preventDefault(); notice('Advanced Accessories', 'Select an owned accessory to wear or remove it. Up to three accessories can be worn.'); };
        $('avatar-bodycolors-grid').onclick = function (e) {
            var c = e.target.closest('[data-body-color]'); if (!c) return;
            v.color = c.dataset.bodyColor; BODY_PARTS.forEach(function (part) { v.bodyColors[part] = v.color; }); saveAvatar(v); render();
        };
        $('avatar-adv-colors-btn').onclick = function (e) {
            e.preventDefault();
            var html = '<p class="small" style="margin-bottom:8px;">Choose a body part and a color.</p><select id="avatar-color-part" class="form-control input-field">' + BODY_PARTS.map(function (part) { return '<option>' + E(part) + '</option>'; }).join('') + '</select>' +
                '<div class="archive-advanced-palette">' + ADVANCED_COLORS.map(function (c) { return '<button type="button" data-advanced-color="' + c.hexColor + '" title="' + E(c.name) + '" aria-label="' + E(c.name) + '" style="background:' + c.hexColor + '"></button>'; }).join('') + '</div>';
            var modal = A.showDialog('Advanced Body Colors', html);
            modal.querySelector('.archive-advanced-palette').onclick = function (ev) {
                var c = ev.target.closest('[data-advanced-color]'); if (!c) return;
                var part = $('avatar-color-part').value; v.bodyColors[part] = c.dataset.advancedColor;
                v.color = c.dataset.advancedColor; saveAvatar(v); syncPreview(); A.closeDialog(); render();
            };
        };
        $('create-outfit-btn').onclick = function () {
            A.showDialog('Create New Outfit', '<label for="new-outfit-name">Outfit Name</label><input id="new-outfit-name" class="form-control input-field" maxlength="50" placeholder="Name your outfit" style="margin-top:8px;">',
                '<button type="button" class="btn-primary-md" id="save-outfit">Create</button><button type="button" class="btn-control-md" id="dialog-done">Cancel</button>');
            $('save-outfit').onclick = function () {
                var name = $('new-outfit-name').value.trim(); if (!name) { $('new-outfit-name').focus(); return; }
                var outfits = A.readJSON('rbx_outfits', []); if (!Array.isArray(outfits)) outfits = [];
                outfits.push({id:'outfit-' + Date.now(), name:name, avatar:JSON.parse(JSON.stringify(v))}); write('rbx_outfits', outfits); A.closeDialog(); render();
            };
        };
        render();
    }

    function initInventory() {
        var q = params(), keyword = (q.get('q') || '').trim(), category = keyword ? 'Search Results' : (q.get('category') || 'Hats');
        var page = 1, perPage = 12, placeFilter = 'Created by Me';
        var categories = ['Hats','Hair','Face Accessories','Shirts','Pants','T-Shirts','Faces','Heads','Packages','Gear','Places','Models','Decals','Audio','Animations','Game Passes'];
        if (!keyword && categories.indexOf(category) < 0) category = 'Hats';
        if (keyword && $('navbar-search-input')) $('navbar-search-input').value = keyword;
        function renderMenus() {
            var menu = categories.map(function (cat) {
                return '<li class="menu-option"><a href="#" data-inv-category="' + E(cat) + '" class="menu-link' + (cat === category ? ' active' : '') + '">' + E(cat) + '</a></li>';
            }).join('');
            $('inv-category-menu').innerHTML = menu;
            $('inv-mobile-cat-menu').innerHTML = categories.map(function (cat) { return '<li><a href="#" data-inv-category="' + E(cat) + '">' + E(cat) + '</a></li>'; }).join('');
            $('inv-mobile-cat-label').textContent = category;
        }
        function render() {
            renderMenus();
            $('inv-cat-title').textContent = category;
            $('inv-getmore-text').textContent = 'Explore the catalog to find more ' + (category === 'Search Results' ? 'items' : category) + '!';
            var catLink = ['Shirts','Pants','T-Shirts'].indexOf(category) >= 0 ? 'Clothing' :
                (category === 'Gear' ? 'Gear' : (category === 'Faces' || category === 'Heads' ? 'Body Parts' : 'Accessories'));
            $('inv-getmore-btn').href = category === 'Game Passes' ? 'games.html' : 'catalog.html?cat=' + encodeURIComponent(catLink);
            if (category === 'Game Passes') $('inv-getmore-text').textContent = 'Explore games to find more passes!';
            show($('inv-getmore-box'), category !== 'Places');
            show($('inv-places-filter-box'), category === 'Places');
            var items = [];
            if (category === 'Places') {
                items = placeFilter === 'Created by Me' ? A.GAMES.filter(function (g) { return g.id === 'default'; }) :
                    (placeFilter === 'My Games' ? A.GAMES.filter(function (g) { return g.id === 'default' || g.id === '189707'; }) : A.GAMES.filter(function (g) { return g.id !== 'default'; }).slice(0, 8));
            } else {
                var passes = A.readJSON('rbx_gamepasses', []); if (!Array.isArray(passes)) passes = [];
                if (category === 'Game Passes') items = passes;
                else if (category === 'Search Results') items = ownedItems().concat(passes).filter(function (it) { return it.name.toLowerCase().indexOf(keyword.toLowerCase()) !== -1; });
                else items = ownedItems().filter(function (it) { return itemCategory(it) === category; });
            }
            var totalPages = Math.max(1, Math.ceil(items.length / perPage)); page = Math.max(1, Math.min(page, totalPages));
            var start = (page - 1) * perPage, showing = items.slice(start, start + perPage);
            $('inv-showing-text').textContent = items.length ? 'Showing ' + (start + 1) + ' - ' + (start + showing.length) + ' of ' + items.length + ' results' : 'Showing 0 results';
            $('inv-page-cur').textContent = page; $('inv-page-total').textContent = totalPages;
            $('inv-page-prev').classList.toggle('disabled', page <= 1); $('inv-page-next').classList.toggle('disabled', page >= totalPages);
            $('assetsItems').innerHTML = category === 'Places' ? showing.map(function (g) {
                return '<li class="list-item item-card"><a class="item-card-container" href="game.html?id=' + encodeURIComponent(g.id) + '"><div class="item-card-link"><div class="item-card-thumb-container"><img class="item-card-thumb" src="' + g.icon + '" alt="' + E(g.name) + '"></div></div><div class="item-card-caption"><div class="item-card-name text-overflow">' + E(g.name) + '</div><div class="item-card-label small">By ' + E(g.creator) + '</div></div></a></li>';
            }).join('') : showing.map(function (it) {
                if (it.type === 'pass') return '<li class="list-item item-card"><a class="item-card-container" href="game.html?id=' + encodeURIComponent(it.gameId) + '"><div class="item-card-link"><div class="item-card-thumb-container"><img class="item-card-thumb" src="' + asset(it.thumb) + '" alt="' + E(it.name) + '"></div></div><div class="item-card-caption"><div class="item-card-name text-overflow">' + E(it.name) + '</div><div class="item-card-label small">Game Pass</div></div></a></li>';
                return itemCard(it);
            }).join('');
            var empty = $('inv-empty-box'); show(empty, !items.length);
            empty.textContent = category === 'Search Results' ? 'No owned items matched “' + keyword + '”.' : 'There are no items in this category.';
        }
        function choose(e) {
            var el = e.target.closest('[data-inv-category]'); if (!el) return;
            e.preventDefault(); category = el.dataset.invCategory; keyword = ''; page = 1; $('inv-mobile-cat-menu').style.display = 'none'; render();
        }
        $('inv-category-menu').onclick = choose; $('inv-mobile-cat-menu').onclick = choose;
        $('inv-mobile-cat-btn').onclick = function (e) { e.stopPropagation(); var menu = $('inv-mobile-cat-menu'); menu.style.display = menu.style.display === 'block' ? 'none' : 'block'; };
        $('inv-places-btn').onclick = function (e) { e.stopPropagation(); var menu = $('inv-places-menu'); menu.style.display = menu.style.display === 'block' ? 'none' : 'block'; };
        $('inv-places-menu').onclick = function (e) {
            var el = e.target.closest('[data-pval]'); if (!el) return; e.preventDefault();
            placeFilter = el.dataset.pval; $('inv-places-label').textContent = placeFilter; $('inv-places-menu').style.display = 'none'; page = 1; render();
        };
        document.addEventListener('click', function (e) {
            if ($('inv-mobile-cat-menu') && !e.target.closest('#inv-mobile-cat-wrap')) $('inv-mobile-cat-menu').style.display = 'none';
            if ($('inv-places-menu') && !e.target.closest('#inv-places-filter-box')) $('inv-places-menu').style.display = 'none';
        });
        $('inv-page-prev').onclick = function () { if (page > 1) { page--; render(); } };
        $('inv-page-next').onclick = function () { page++; render(); };
        $('inv-rec-grid').innerHTML = recommendationCards(recommended());
        render();
    }

    function initFriends() {
        var state = A.getFriendsState(), q = params(), keyword = (q.get('q') || '').trim(), tab = 'friends', page = 1, perPage = 12;
        if (keyword && $('navbar-search-input')) $('navbar-search-input').value = keyword;
        var labels = {friends:'Friends', following:'Following', followers:'Followers', requests:'Requests'};
        function save() { write('rbx_friends_state', state); A.updateBadges(); }
        function card(p) {
            var isFriend = state.friends.indexOf(p.id) !== -1, isRequest = state.requests.indexOf(p.id) !== -1;
            var following = state.following.indexOf(p.id) !== -1;
            var status = p.status === 'game' ? '<a class="avatar-status-link text-game" href="game.html?id=' + encodeURIComponent(p.game || '189707') + '">Playing a game</a>' :
                '<span class="avatar-card-label">' + (p.status === 'online' ? 'Online' : 'Offline') + '</span>';
            var actions = isRequest ? '<div class="archive-friend-actions"><button type="button" class="btn-primary-xs" data-faction="accept" data-person="' + E(p.id) + '">Accept</button><button type="button" class="btn-control-xs" data-faction="ignore" data-person="' + E(p.id) + '">Ignore</button></div>' :
                '<div class="archive-friend-actions"><a class="text-link small" href="messages.html?to=' + encodeURIComponent(p.name) + '">Message</a> ' +
                (isFriend ? '<button type="button" class="archive-link-button" data-faction="unfriend" data-person="' + E(p.id) + '">Unfriend</button>' :
                '<button type="button" class="archive-link-button" data-faction="' + (following ? 'unfollow' : 'follow') + '" data-person="' + E(p.id) + '">' + (following ? 'Unfollow' : 'Follow') + '</button>') + '</div>';
            return '<li class="list-item avatar-card"><div class="avatar-card-container">' +
                '<a class="avatar avatar-card-fullbody" href="friends.html?q=' + encodeURIComponent(p.name) + '"><img class="avatar-card-image" src="' + personImage(p, 'body') + '" alt="' + E(p.name) + '"></a>' +
                '<div class="avatar-card-caption"><div class="text-overflow"><a class="avatar-card-name text-name" href="friends.html?q=' + encodeURIComponent(p.name) + '">' + E(p.name) + '</a></div>' + status + actions + '</div></div></li>';
        }
        function render() {
            document.querySelectorAll('[data-ftab]').forEach(function (el) { el.classList.toggle('active', el.dataset.ftab === tab); });
            $('friends-req-tab-label').textContent = 'Requests' + (state.requests.length ? ' (' + state.requests.length + ')' : '');
            var list = keyword ? PEOPLE.filter(function (p) { return p.name.toLowerCase().indexOf(keyword.toLowerCase()) >= 0; }) :
                (state[tab] || []).map(person).filter(Boolean);
            $('friends-subtitle').textContent = (keyword ? 'Search Results' : labels[tab]) + ' (' + list.length + ')';
            var banner = $('friends-search-banner'); show(banner, !!keyword);
            banner.innerHTML = keyword ? 'Showing people matching <strong>' + E(keyword) + '</strong> (<a href="friends.html" class="text-link">Clear Search</a>)' : '';
            show($('friends-ignore-all'), !keyword && tab === 'requests' && state.requests.length > 0);
            var max = Math.max(1, Math.ceil(list.length / perPage)); page = Math.max(1, Math.min(page, max));
            $('friends-cur-page').textContent = page; $('friends-total-pages').textContent = max;
            $('friends-prev').classList.toggle('disabled', page <= 1); $('friends-next').classList.toggle('disabled', page >= max);
            $('friends-cards-grid').innerHTML = list.slice((page - 1) * perPage, page * perPage).map(card).join('');
            show($('friends-empty-msg'), !list.length);
            $('friends-empty-msg').textContent = keyword ? 'No people matched your search in this local archive.' : 'No users to display in this tab.';
        }
        document.querySelectorAll('[data-ftab]').forEach(function (el) {
            el.onclick = function (e) { e.preventDefault(); tab = el.dataset.ftab; keyword = ''; page = 1; render(); };
        });
        $('friends-cards-grid').onclick = function (e) {
            var el = e.target.closest('[data-faction]'); if (!el) return;
            var id = el.dataset.person, act = el.dataset.faction;
            if (act === 'accept') { state.requests = state.requests.filter(function (x) { return x !== id; }); if (state.friends.indexOf(id) < 0) state.friends.push(id); }
            if (act === 'ignore') state.requests = state.requests.filter(function (x) { return x !== id; });
            if (act === 'unfriend') state.friends = state.friends.filter(function (x) { return x !== id; });
            if (act === 'follow' && state.following.indexOf(id) < 0) state.following.push(id);
            if (act === 'unfollow') state.following = state.following.filter(function (x) { return x !== id; });
            save(); render();
        };
        $('friends-ignore-all').onclick = function () { state.requests = []; save(); render(); };
        $('friends-prev').onclick = function () { if (page > 1) { page--; render(); } };
        $('friends-next').onclick = function () { page++; render(); };
        render();
    }

    var GROUPS = [
        {id:'1137635', name:'berezaa Games™', owner:'berezaa', members:205000, clan:45, games:['258258996'],
            desc:'Welcome to berezaa Games! Join our community and explore the worlds we create.\n\nHome of Miner’s Haven.', shout:'Thanks for playing Miner’s Haven! See you in game.', icon:'1137635'},
        {id:'3059674', name:'Badimo', owner:'asimo3089', members:482910, clan:45, games:[],
            desc:'Welcome to Badimo, the group behind Jailbreak! Join us for updates and community news.', shout:'Thanks for playing Jailbreak!', icon:'3059674'},
        {id:'1103278', name:'StyLiS Studios', owner:'litozinnamon', members:190000, clan:60, games:['292439477'],
            desc:'Welcome to StyLiS Studios, creators of Phantom Forces. Join the group for news and updates.', shout:'Thank you for playing Phantom Forces!', icon:'1103278'},
        {id:'2649054', name:'Typical Games', owner:'TypicalType', members:125000, clan:18, games:['277751860'],
            desc:'Welcome to Typical Games! Home of Epic Minigames and other adventures.', shout:'Enjoy the latest Epic Minigames!', icon:'2649054'},
        {id:'7', name:'ROBLOX', owner:'ROBLOX', members:320000, clan:0, games:[],
            desc:'The official Roblox community. Come create, play, and imagine together.', shout:'Welcome to ROBLOX!', icon:'7'},
        {id:'650266', name:'Trade.', owner:'WhoseTrade', members:80000, clan:0, games:[],
            desc:'A community of Roblox traders and collectors.', shout:'Remember to trade safely.', icon:'650266'}
    ];
    var DEFAULT_GROUPS = {joined:['1137635','3059674','1103278'], primary:'1137635', wall:{}, shouts:{}, customGroups:[]};
    function groupState() {
        var state = A.readJSON('rbx_groups_state', DEFAULT_GROUPS);
        if (!state || !Array.isArray(state.joined)) state = JSON.parse(JSON.stringify(DEFAULT_GROUPS));
        state.wall = state.wall || {}; state.shouts = state.shouts || {}; state.customGroups = state.customGroups || [];
        return state;
    }
    function initGroups() {
        var state = groupState(), q = params();
        var allGroups = GROUPS.concat(state.customGroups), gid = q.get('gid') || state.primary || '1137635';
        var current = allGroups.find(function (g) { return g.id === gid; }) || allGroups[0];
        var search = (q.get('q') || '').trim();
        var searchInput = $('ctl00_cphRoblox_GroupSearchBar_SearchKeyword');
        if (search) { searchInput.value = search; if ($('navbar-search-input')) $('navbar-search-input').value = search; }
        function save() { write('rbx_groups_state', state); }
        function groupImg(g) { return asset('images/Thumbnails/groups/group_' + (g.icon || '7') + '.png'); }
        function joined(g) { return state.joined.indexOf(g.id) !== -1; }
        function groupHref(g) { return 'groups.html?gid=' + encodeURIComponent(g.id); }
        function drawMyGroups() {
            var mine = allGroups.filter(joined);
            $('my-groups-list').innerHTML = mine.length ? mine.map(function (g) {
                return '<div class="groupEmblemThumbnail' + (g.id === current.id ? ' archive-current-group' : '') + '"><a href="' + groupHref(g) + '" title="' + E(g.name) + '"><img src="' + groupImg(g) + '" width="75" height="75" alt="' + E(g.name) + '"><div class="text-overflow">' + E(g.name) + (state.primary === g.id ? ' ★' : '') + '</div></a></div>';
            }).join('') : '<p class="small">No groups joined yet.</p>';
        }
        function drawMembers() {
            var rank = $('ctl00_cphRoblox_rbxGroupRoleSetMembersPane_dlRolesetList').value || 'All Members';
            var members = PEOPLE.filter(function (p) { return ['156','261','80254','504316','691357','15960607'].indexOf(p.id) >= 0; });
            if (rank === 'Owner') members = members.slice(0, 1);
            else if (rank === 'Administrators') members = members.slice(1, 3);
            else if (rank === 'Members') members = members.slice(3);
            $('group-members-grid').innerHTML = members.map(function (p) {
                return '<div class="GroupMember"><a href="friends.html?q=' + encodeURIComponent(p.name) + '"><img src="' + personImage(p, 'body') + '" width="75" height="75" alt="' + E(p.name) + '"><div class="NameText">' + E(p.name) + '</div></a></div>';
            }).join('');
        }
        function drawTabs() {
            var games = (current.games || []).map(function (id) { return A.GAMES.find(function (g) { return g.id === id; }); }).filter(Boolean);
            $('GroupsPeoplePane_Games').innerHTML = games.length ? '<div class="results-container">' + games.map(function (g) {
                return '<div class="GroupPlace"><a href="game.html?id=' + encodeURIComponent(g.id) + '"><img src="' + g.icon + '" alt="' + E(g.name) + '"><div class="PlaceName">' + E(g.name) + '</div></a><div class="PlayersOnline">' + E(g.playingStr) + '</div></div>';
            }).join('') + '</div>' : '<div class="info">No game thumbnails are saved for this group in the local archive.</div>';
            $('GroupsPeoplePane_Clan').innerHTML = '<div class="info">' + (current.clan ? E(current.clan) + ' clan members' : 'This group does not have a clan.') + '</div>';
            var select = $('ctl00_cphRoblox_rbxGroupRoleSetMembersPane_dlRolesetList');
            select.innerHTML = ['All Members','Owner','Administrators','Members'].map(function (x) { return '<option>' + x + '</option>'; }).join('');
            select.onchange = drawMembers; drawMembers();
            var allies = allGroups.filter(function (g) { return g.id !== current.id; }).slice(0, 3);
            $('GroupsPeoplePane_Allies').innerHTML = allies.map(function (g) { return '<div class="GroupAllyCard"><a href="' + groupHref(g) + '"><img src="' + groupImg(g) + '" alt="' + E(g.name) + '"><div class="text-overflow">' + E(g.name) + '</div></a></div>'; }).join('');
            $('GroupsPeoplePane_Enemies').innerHTML = '<div class="info">No enemies to display.</div>';
            $('GroupsPeoplePane_Items').innerHTML = A.CATALOG_ITEMS.filter(function (it) { return it.cat === 'Clothing'; }).map(function (it) {
                return '<div class="GroupStoreItem"><a href="catalog.html?q=' + encodeURIComponent(it.name) + '"><img src="' + thumb(it) + '" alt="' + E(it.name) + '"><div class="text-overflow">' + E(it.name) + '</div></a><div class="text-robux">R$ ' + A.fmtNum(it.price) + '</div></div>';
            }).join('');
            $('GroupsPeoplePane_Payouts').innerHTML = '<div class="info">Payouts are available to group administrators in the original Roblox site.</div>';
        }
        function drawWall() {
            var posts = state.wall[current.id] || [
                {name:current.owner, text:'Welcome to the group!', date:'8/17/2017', person:null},
                {name:'builderman', text:'Great to see everyone here!', date:'8/16/2017', person:'156'}
            ];
            $('group-wall-posts').innerHTML = posts.map(function (post, i) {
                var user = person(post.person);
                return '<div class="GroupWall_PostContainer ' + (i % 2 ? 'AlternatingItemTemplateOdd' : 'AlternatingItemTemplateEven') + '"><div class="RepeaterImage" style="width:60px;"><img src="' + personImage(user, 'head') + '" width="48" height="48" alt=""></div><div class="RepeaterText" style="width:calc(100% - 80px);"><a href="friends.html?q=' + encodeURIComponent(post.name) + '"><strong>' + E(post.name) + '</strong></a><div style="white-space:pre-wrap;overflow-wrap:anywhere;">' + E(post.text) + '</div><span style="color:#888;font-size:12px;">' + E(post.date) + '</span></div></div>';
            }).join('');
        }
        function drawGroup() {
            drawMyGroups();
            $('group-emblem-img').src = groupImg(current); $('group-emblem-img').alt = current.name;
            $('group-name-heading').textContent = current.name; $('group-desc-pre').textContent = current.desc;
            $('group-owner-link').textContent = current.owner; $('group-owner-link').href = 'friends.html?q=' + encodeURIComponent(current.owner);
            $('MemberCount').textContent = 'Members: ' + A.fmtNum(current.members || 0);
            $('group-clan-count').textContent = A.fmtNum(current.clan || 0);
            $('ctl00_cphRoblox_StatusRank').textContent = joined(current) ? (current.owner === 'username' ? 'Owner' : 'Member') : 'Guest';
            var shout = state.shouts[current.id];
            $('group-shout-text').textContent = shout ? shout.text : current.shout;
            $('group-shout-author').textContent = shout ? 'username' : current.owner;
            $('group-shout-author').href = 'friends.html?q=' + encodeURIComponent(shout ? 'username' : current.owner);
            $('group-shout-date').textContent = shout ? 'Just now' : '8/17/2017';
            $('ctl00_cphRoblox_LeaveButton').value = joined(current) ? 'Leave Group' : 'Join Group';
            $('ctl00_cphRoblox_MakePrimaryGroupButton').value = state.primary === current.id ? 'Primary Group' : 'Make Primary';
            $('ctl00_cphRoblox_MakePrimaryGroupButton').disabled = !joined(current) || state.primary === current.id;
            document.title = current.name + ' - Groups - ROBLOX'; drawTabs(); drawWall();
        }
        function searchGroups() {
            search = searchInput.value.trim();
            var results = allGroups.filter(function (g) { return !search || g.name.toLowerCase().indexOf(search.toLowerCase()) >= 0 || g.owner.toLowerCase().indexOf(search.toLowerCase()) >= 0; });
            var box = $('group-search-results');
            box.innerHTML = '<h3>Group Search Results (' + results.length + ')</h3>' + (results.length ? results.map(function (g) {
                return '<div class="archive-group-result"><a href="' + groupHref(g) + '"><img src="' + groupImg(g) + '" alt="' + E(g.name) + '"><span><strong>' + E(g.name) + '</strong><br><span class="small">By ' + E(g.owner) + ' · ' + A.fmtNum(g.members || 0) + ' members</span></span></a></div>';
            }).join('') : '<p>No groups in this local archive matched your search.</p>') + '<div style="clear:both"></div>';
            box.style.display = 'block'; $('description').style.display = 'none'; $('GroupsPeopleContainer').style.display = 'none'; $('ctl00_cphRoblox_GroupWallPane_Wall').style.display = 'none';
        }
        $('ctl00_cphRoblox_GroupSearchBar_SearchButton').onclick = searchGroups;
        searchInput.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); searchGroups(); } };
        document.querySelectorAll('[data-gtab]').forEach(function (el) {
            el.onclick = function () {
                var target = el.dataset.gtab;
                document.querySelectorAll('[data-gtab]').forEach(function (t) { t.classList.toggle('active', t === el); });
                document.querySelectorAll('#GroupsPeople_Pane > .tab-content').forEach(function (p) { p.style.display = p.id === 'GroupsPeoplePane_' + target ? 'block' : 'none'; });
            };
        });
        $('ctl00_cphRoblox_GroupStatusPane_StatusSubmitButton').onclick = function () {
            var text = $('ctl00_cphRoblox_GroupStatusPane_StatusTextBox').value.trim();
            if (!joined(current)) { notice('Group Shout', 'Join this group before posting in the local demo.'); return; }
            if (!text) return;
            state.shouts[current.id] = {text:text.slice(0, 240)}; save(); $('ctl00_cphRoblox_GroupStatusPane_StatusTextBox').value = ''; drawGroup();
        };
        $('ctl00_cphRoblox_GroupWallPane_NewPostButton').onclick = function () {
            var input = $('ctl00_cphRoblox_GroupWallPane_NewPost'), text = input.value.trim();
            if (!joined(current)) { notice('Group Wall', 'Join this group before posting in the local demo.'); return; }
            if (!text) return;
            var defaults = state.wall[current.id] || [{name:current.owner, text:'Welcome to the group!', date:'8/17/2017', person:null}];
            defaults.unshift({name:'username', text:text.slice(0,500), date:'Just now', person:'2231221'}); state.wall[current.id] = defaults; save(); input.value = ''; drawWall();
        };
        $('ctl00_cphRoblox_MakePrimaryGroupButton').onclick = function () { if (joined(current)) { state.primary = current.id; save(); drawGroup(); } };
        $('ctl00_cphRoblox_LeaveButton').onclick = function () {
            if (!joined(current)) { state.joined.push(current.id); save(); drawGroup(); return; }
            A.showDialog('Leave Group', '<p>Leave <strong>' + E(current.name) + '</strong> in this local demo?</p>', '<button class="btn-primary-md" type="button" id="confirm-leave-group">Leave</button><button class="btn-control-md" type="button" id="dialog-done">Cancel</button>');
            $('confirm-leave-group').onclick = function () { state.joined = state.joined.filter(function (id) { return id !== current.id; }); if (state.primary === current.id) state.primary = state.joined[0] || ''; save(); A.closeDialog(); drawGroup(); };
        };
        $('GroupAdminButton').onclick = function () { notice('Group Admin', 'Group administration is not connected to Roblox in this local recreation.'); };
        $('AdvertiseGroupButton').onclick = function () { notice('Advertise Group', 'Advertising is not connected to Roblox in this local recreation.'); };
        $('GroupAuditLogButton').onclick = function () { notice('Audit Log', 'There are no administrator actions in this local demo.'); };
        document.querySelectorAll('.group-report-link').forEach(function (el) { el.onclick = function (e) { e.preventDefault(); notice('Report Abuse', 'Reports cannot be submitted from this offline recreation.'); }; });
        $('CreateGroupBtn').setAttribute('role', 'button'); $('CreateGroupBtn').setAttribute('tabindex', '0');
        $('CreateGroupBtn').onclick = function () {
            A.showDialog('Create a Group', '<p class="small" style="margin-bottom:10px;">Create a local demo group for 100 R$.</p><label for="new-group-name">Group Name</label><input class="form-control input-field" id="new-group-name" maxlength="50" placeholder="Group name"><label for="new-group-description" style="display:block;margin-top:10px;">Description</label><textarea class="form-control input-field" id="new-group-description" maxlength="300" placeholder="Description" style="min-height:70px;"></textarea><div id="new-group-error" class="text-error small"></div>',
                '<button type="button" class="btn-primary-md" id="confirm-new-group">Create for 100 R$</button><button type="button" class="btn-control-md" id="dialog-done">Cancel</button>');
            $('confirm-new-group').onclick = function () {
                var name = $('new-group-name').value.trim();
                if (!name) { $('new-group-error').textContent = 'Please enter a group name.'; return; }
                if (A.getRobux() < 100) { $('new-group-error').textContent = 'You need at least 100 R$ in your demo balance.'; return; }
                var g = {id:'local-' + Date.now(), name:name, owner:'username', members:1, clan:0, games:[], desc:$('new-group-description').value.trim(), shout:'Welcome to our new group!', icon:'7'};
                state.customGroups.push(g); state.joined.push(g.id); state.primary = g.id; save(); A.setRobux(A.getRobux() - 100); A.closeDialog(); A.navigate(groupHref(g));
            };
        };
        $('CreateGroupBtn').onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.click(); } };
        drawGroup(); if (search) searchGroups();
    }

    function initMessages() {
        var messages = A.getMessages(), folder = 'inbox', page = 1, selected = [], detail = null, perPage = 10;
        function save() { write('rbx_messages', messages); A.updateBadges(); }
        function unreadCount() { return messages.filter(function (m) { return m.folder === 'inbox' && m.unread; }).length; }
        function messageList() { return messages.filter(function (m) { return m.folder === folder; }); }
        function render() {
            document.querySelectorAll('[data-mtab]').forEach(function (el) { el.classList.toggle('active', el.dataset.mtab === folder); });
            $('msg-tab-inbox-lbl').textContent = 'Inbox' + (unreadCount() ? ' (' + unreadCount() + ')' : '');
            $('msg-btn-archive').textContent = folder === 'archive' ? 'Move to Inbox' : 'Archive';
            var list = messageList(), max = Math.max(1, Math.ceil(list.length / perPage));
            page = Math.max(1, Math.min(page, max)); var slice = list.slice((page - 1) * perPage, page * perPage);
            $('msg-cur-page').textContent = page; $('msg-total-pages').textContent = max;
            $('msg-prev-btn').classList.toggle('disabled', page <= 1); $('msg-next-btn').classList.toggle('disabled', page >= max);
            $('msg-select-all').checked = slice.length > 0 && slice.every(function (m) { return selected.indexOf(m.id) >= 0; });
            $('messages-list').innerHTML = slice.map(function (m, idx) {
                var checkboxId = 'message-check-' + idx;
                return '<li class="messageDivider' + (m.unread ? ' unread' : '') + '" data-message-id="' + E(m.id) + '" role="button" tabindex="0">' +
                    '<div class="checkbox"><input type="checkbox" id="' + checkboxId + '" data-message-check="' + E(m.id) + '"' + (selected.indexOf(m.id) >= 0 ? ' checked' : '') + '><label for="' + checkboxId + '">&nbsp;</label></div>' +
                    '<span class="avatar"><img class="avatar-card-image" src="' + asset(m.avatar || 'images/Thumbnails/avatars/user_1_head.png') + '" alt=""></span>' +
                    '<span class="message-summary-content"><span class="message-summary-sender">' + E(folder === 'sent' ? 'To: ' + m.to : m.from) + '</span>' +
                    '<span class="message-summary-body"><span class="subject">' + E(m.subject) + '</span> – ' + E((m.body || '').replace(/\s+/g, ' ')) + '</span><span class="message-summary-date">' + E(m.date) + '</span></span></li>';
            }).join('');
            show($('messages-empty-box'), !slice.length); show($('messages-list'), !!slice.length);
            show($('messages-list-view'), !detail); show($('message-detail-view'), !!detail);
        }
        function getMessage(id) { return messages.find(function (m) { return m.id === id; }); }
        function openMessage(id) {
            var m = getMessage(id); if (!m) return;
            detail = m.id; m.unread = false; save(); render();
            $('msg-detail-avatar').src = asset(m.avatar || 'images/Thumbnails/avatars/user_1_head.png');
            $('msg-detail-subject').textContent = m.subject;
            $('msg-detail-meta').textContent = (m.folder === 'sent' ? 'To: ' + m.to : 'From: ' + m.from) + '  •  ' + m.date;
            $('msg-detail-body').textContent = m.body;
            $('msg-reply-input').value = '';
            $('msg-detail-archive').textContent = m.folder === 'archive' ? 'Move to Inbox' : 'Archive';
            show($('msg-reply-box'), m.folder !== 'sent');
        }
        function archiveMessage(m) {
            if (m.folder === 'archive') m.folder = m.folderBeforeArchive || 'inbox';
            else { m.folderBeforeArchive = m.folder; m.folder = 'archive'; }
        }
        function onSelection(fn) {
            messages.forEach(function (m) { if (selected.indexOf(m.id) >= 0) fn(m); }); selected = []; save(); render();
        }
        function sendMessage(to, subject, body) {
            messages.unshift({id:'sent-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7), folder:'sent', from:'username', to:to,
                subject:subject, body:body, date:'Just now', unread:false, avatar:'images/Thumbnails/avatars/user_2231221_head.png'});
            save();
        }
        function compose(to, subject) {
            A.showDialog('New Message', '<div class="archive-compose"><label for="compose-to">To</label><input id="compose-to" class="form-control input-field" maxlength="80" value="' + E(to || '') + '"><label for="compose-subject">Subject</label><input id="compose-subject" class="form-control input-field" maxlength="100" value="' + E(subject || '') + '"><label for="compose-body">Message</label><textarea id="compose-body" class="form-control input-field" maxlength="2000" placeholder="Write a message..."></textarea><div id="compose-error" class="text-error small"></div><p class="small text-label">Messages are saved locally in this demo and are not delivered on Roblox.</p></div>',
                '<button type="button" class="btn-primary-md" id="compose-send">Send</button><button type="button" class="btn-control-md" id="dialog-done">Cancel</button>');
            $('compose-send').onclick = function () {
                var toName = $('compose-to').value.trim(), subj = $('compose-subject').value.trim(), body = $('compose-body').value.trim();
                if (!toName || !subj || !body) { $('compose-error').textContent = 'Please fill in the recipient, subject, and message.'; return; }
                sendMessage(toName, subj, body); A.closeDialog(); folder = 'sent'; detail = null; page = 1; selected = []; render();
            };
        }
        document.querySelectorAll('[data-mtab]').forEach(function (el) { el.onclick = function (e) { e.preventDefault(); folder = el.dataset.mtab; detail = null; page = 1; selected = []; render(); }; });
        $('messages-list').onclick = function (e) {
            if (e.target.closest('.checkbox')) return;
            var row = e.target.closest('[data-message-id]'); if (row) openMessage(row.dataset.messageId);
        };
        $('messages-list').onkeydown = function (e) {
            if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-message-id]')) { e.preventDefault(); openMessage(e.target.dataset.messageId); }
        };
        $('messages-list').onchange = function (e) {
            var input = e.target.closest('[data-message-check]'); if (!input) return;
            var id = input.dataset.messageCheck;
            if (input.checked && selected.indexOf(id) < 0) selected.push(id);
            if (!input.checked) selected = selected.filter(function (x) { return x !== id; });
        };
        $('msg-select-all').onchange = function () {
            var visible = messageList().slice((page - 1) * perPage, page * perPage);
            selected = this.checked ? visible.map(function (m) { return m.id; }) : []; render();
        };
        $('msg-btn-archive').onclick = function () { onSelection(archiveMessage); };
        $('msg-btn-read').onclick = function () { onSelection(function (m) { m.unread = false; }); };
        $('msg-btn-unread').onclick = function () { onSelection(function (m) { m.unread = true; }); };
        $('msg-btn-read-all').onclick = function () { messageList().forEach(function (m) { m.unread = false; }); save(); render(); };
        $('msg-btn-compose').onclick = function () { compose('', ''); };
        $('msg-prev-btn').onclick = function () { if (page > 1) { page--; selected = []; render(); } };
        $('msg-next-btn').onclick = function () { page++; selected = []; render(); };
        $('msg-detail-back').onclick = function () { detail = null; render(); };
        $('msg-detail-archive').onclick = function () { var m = getMessage(detail); if (m) archiveMessage(m); detail = null; save(); render(); };
        $('msg-detail-unread').onclick = function () { var m = getMessage(detail); if (m) m.unread = true; detail = null; save(); render(); };
        $('msg-detail-report').onclick = function (e) { e.preventDefault(); notice('Report Abuse', 'Reports cannot be submitted from this offline recreation.'); };
        $('msg-reply-send').onclick = function () {
            var m = getMessage(detail), body = $('msg-reply-input').value.trim(); if (!m || !body) return;
            sendMessage(m.from, /^Re:/i.test(m.subject) ? m.subject : 'Re: ' + m.subject, body);
            $('msg-reply-input').value = ''; notice('Message Sent', 'Your reply has been saved to Sent in this local demo.');
        };
        render();
        var target = params().get('to'); if (target) compose(target, '');
    }

    A.initAdditionalPage = function () {
        var page = document.body.getAttribute('data-internal-page-name');
        if (page === 'Avatar') initAvatar();
        else if (page === 'Inventory') initInventory();
        else if (page === 'Friends') initFriends();
        else if (page === 'Groups') initGroups();
        else if (page === 'Messages') initMessages();
    };
    A.initAdditionalPage();
})();
