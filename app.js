    // --- PWA DYNAMIQUE ---
    (function initPWA() {
        const manifest = {
            "name": "Mes Courses Pro", "short_name": "Courses Pro", "start_url": window.location.href.split('?')[0],
            "display": "standalone", "background_color": "#f8f9fa", "theme_color": "#2c3e50",
            "icons": [{ "src": "data:image/svg+xml;charset=utf-8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%2327ae60'/><text x='50' y='65' font-size='50' text-anchor='middle' fill='white'>🛒</text></svg>", "sizes": "512x512", "type": "image/svg+xml", "purpose": "any maskable" }]
        };
        const link = document.createElement('link'); link.rel = 'manifest';
        link.href = URL.createObjectURL(new Blob([JSON.stringify(manifest)], {type: 'application/manifest+json'}));
        document.head.appendChild(link);
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register(URL.createObjectURL(new Blob(["self.addEventListener('fetch', function(e) {});"], {type: 'application/javascript'}))).catch(()=>{});
        }
    })();

    // --- FIREBASE CONFIG ---
    const firebaseConfig = {
      apiKey: "AIzaSyDageL5yxmvfwQmoPLkBdy1Q86X0uVVxmA",
      authDomain: "courses-a9c65.firebaseapp.com",
      projectId: "courses-a9c65",
      storageBucket: "courses-a9c65.firebasestorage.app",
      messagingSenderId: "847747938532",
      appId: "1:847747938532:web:6754196393d36588bc54f1"
    };
    firebase.initializeApp(firebaseConfig);
    const auth = firebase.auth();
    const fs = firebase.firestore();

    let currentUser = null;
    let authMode = 'login';
    let userDb = { shops: [], budget: 0 };
    let sharedCatalogue = [];
    let sharedShops = [];

    // --- AUTHENTIFICATION ---
    function setAuthMode(mode) {
        authMode = mode;
        document.getElementById('tabLogin').classList.toggle('active', mode === 'login');
        document.getElementById('tabRegister').classList.toggle('active', mode === 'register');
        document.getElementById('authTitle').innerText = mode === 'login' ? 'Connexion' : 'Inscription';
        document.getElementById('btnForgot').style.display = mode === 'login' ? 'block' : 'none';
    }

    function handleAuth() {
        const e = document.getElementById('authEmail').value.trim();
        const p = document.getElementById('authPassword').value;
        if(!e || !p) return alert("Champs requis.");
        if (authMode === 'login') auth.signInWithEmailAndPassword(e, p).catch(err => alert("Erreur : " + err.message));
        else auth.createUserWithEmailAndPassword(e, p).catch(err => alert("Erreur : " + err.message));
    }

    function handleForgotPassword() {
        const e = document.getElementById('authEmail').value.trim();
        if(!e) return alert("Saisissez votre e-mail d'abord.");
        auth.sendPasswordResetEmail(e).then(() => alert("E-mail envoyé !")).catch(err => alert("Erreur : " + err.message));
    }

    auth.onAuthStateChanged(user => {
        if (user) {
            currentUser = user;
            document.getElementById('authScreen').style.display = 'none';
            document.getElementById('appScreen').style.display = 'flex';
            
            fs.collection('users_data').doc(user.uid).onSnapshot(doc => {
                if (doc.exists) userDb = doc.data();
                else { userDb = { shops: [], budget: 0 }; fs.collection('users_data').doc(user.uid).set(userDb); }
                refreshEnseigneDatalist();
                render();
            });

            fs.collection('global_catalogue').onSnapshot(snapshot => {
                sharedCatalogue = [];
                snapshot.forEach(doc => sharedCatalogue.push({ id: doc.id, ...doc.data() }));
                refreshEnseigneDatalist();
                if(document.getElementById('modalCat').style.display === 'flex') renderCatList();
            });

            fs.collection('global_shops').onSnapshot(snapshot => {
                sharedShops = [];
                const dl = document.getElementById('sharedShopsList');
                dl.innerHTML = "";
                snapshot.forEach(doc => {
                    const data = doc.data();
                    const sName = data.name;
                    const sEnseigne = data.enseigne || sName;
                    sharedShops.push({ id: doc.id, name: sName, enseigne: sEnseigne });
                    dl.innerHTML += `<option value="${esc(sName)}" label="${esc(sEnseigne)}">`;
                });
                refreshEnseigneDatalist();
                render();
                if(document.getElementById('modalCat').style.display === 'flex') renderCatList();
            });

        } else {
            currentUser = null;
            document.getElementById('authScreen').style.display = 'flex';
            document.getElementById('appScreen').style.display = 'none';
        }
    });

    // --- GESTION DES ENSEIGNES ---
    function getShopEnseigne(shopOrName) {
        if (!shopOrName) return '';
        if (typeof shopOrName === 'object') {
            if (shopOrName.enseigne && shopOrName.enseigne !== shopOrName.name) return shopOrName.enseigne;
            const g = sharedShops.find(x => x.name.toLowerCase() === shopOrName.name.toLowerCase());
            return (g && g.enseigne) ? g.enseigne : (shopOrName.enseigne || shopOrName.name);
        }
        const u = (userDb.shops || []).find(x => x.name.toLowerCase() === shopOrName.toLowerCase());
        if (u && u.enseigne && u.enseigne !== u.name) return u.enseigne;
        const g = sharedShops.find(x => x.name.toLowerCase() === shopOrName.toLowerCase());
        if (g && g.enseigne) return g.enseigne;
        return (u && u.enseigne) ? u.enseigne : shopOrName;
    }

    function getSharedEnseignes() {
        const set = new Set();
        sharedShops.forEach(s => { if (s.enseigne) set.add(s.enseigne); });
        (userDb.shops || []).forEach(s => {
            const e = getShopEnseigne(s);
            if (e) set.add(e);
        });
        sharedCatalogue.forEach(c => {
            Object.keys(c.promos || {}).forEach(k => { if (k) set.add(k); });
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }

    function refreshEnseigneDatalist() {
        const dl = document.getElementById('sharedEnseignesList');
        if (!dl) return;
        dl.innerHTML = getSharedEnseignes().map(e => `<option value="${esc(e)}">`).join('');
    }

    function onShopInput(val) {
        const match = sharedShops.find(s => s.name.toLowerCase() === val.trim().toLowerCase());
        if (match && match.enseigne) {
            document.getElementById('inEnseigne').value = match.enseigne;
        }
    }

    function editShopEnseigne(sId) {
        const s = userDb.shops.find(x => x.id == sId);
        if (!s) return;
        const currentEns = getShopEnseigne(s);
        const newEns = prompt(`Enseigne pour "${s.name}" (ex: Carrefour, Leclerc...) :`, currentEns);
        if (newEns === null) return;
        const finalEns = newEns.trim() || s.name;
        s.enseigne = finalEns;

        const docId = s.name.toLowerCase().replace(/[^a-z0-9]/g, "_");
        fs.collection('global_shops').doc(docId).set({ name: s.name, enseigne: finalEns }, { merge: true });
        cloudSave();
    }

    // --- DATA MANAGEMENT ---
    function cloudSave() {
        if (!currentUser) return;
        const scrollPos = document.getElementById('contentZone').scrollTop;
        fs.collection('users_data').doc(currentUser.uid).set(userDb).then(() => { document.getElementById('contentZone').scrollTop = scrollPos; });
    }

    function updateSharedCatalogue(itemName, shopName, price) {
        if (!itemName) return;
        const normalized = itemName.trim();
        const docId = normalized.toLowerCase().replace(/[^a-z0-9]/g, "_");
        fs.collection('global_catalogue').doc(docId).get().then(doc => {
            let pricesObj = {};
            if (doc.exists) pricesObj = doc.data().prices || {};
            if (shopName) pricesObj[shopName] = parseFloat(price) || 0;
            fs.collection('global_catalogue').doc(docId).set({ name: normalized, prices: pricesObj }, { merge: true });
        });
    }

    function upBudget(v) { userDb.budget = parseFloat(v) || 0; cloudSave(); }

    // --- PROMOTIONS PAR PÉRIODE (catalogue, par enseigne) ---
    function todayStr() {
        const d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    function fmtDate(s) { return s ? s.split('-').reverse().join('/') : ''; }
    function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
    function encShop(s) { return encodeURIComponent(s).replace(/'/g, '%27'); }

    function promoStatus(p) {
        const t = todayStr();
        if (t < p.from) return 'future';
        if (t > p.to) return 'past';
        return 'active';
    }

    // Promo en cours pour un produit selon son enseigne (et compatibilité anciens noms de magasins)
    function getActivePromo(item, shopName, enseigne = null) {
        if (!item || !item.promos) return null;
        const ens = enseigne || getShopEnseigne(shopName);
        const candidates = [];
        if (ens && item.promos[ens]) candidates.push(...item.promos[ens]);
        if (shopName && shopName !== ens && item.promos[shopName]) candidates.push(...item.promos[shopName]);
        const actives = candidates.filter(p => promoStatus(p) === 'active' && p.price > 0);
        if (!actives.length) return null;
        return actives.reduce((m, p) => p.price < m.price ? p : m);
    }

    function addPromoToCat(docId) {
        const item = sharedCatalogue.find(c => c.id === docId);
        if (!item) return;
        const enseigne = document.getElementById('promoEnseigne-' + docId).value;
        const price = parseFloat(document.getElementById('promoPrice-' + docId).value);
        const from = document.getElementById('promoFrom-' + docId).value;
        const to = document.getElementById('promoTo-' + docId).value;
        if (!enseigne) return alert("Choisissez une enseigne pour la promo.");
        if (!(price > 0)) return alert("Indiquez le prix promo.");
        if (!from || !to) return alert("Indiquez la date de début et la date de fin.");
        if (to < from) return alert("La date de fin doit être après la date de début.");
        const promos = JSON.parse(JSON.stringify(item.promos || {}));
        if (!promos[enseigne]) promos[enseigne] = [];
        promos[enseigne].push({ price: price, from: from, to: to });
        fs.collection('global_catalogue').doc(docId).update({ promos: promos });
    }

    function delPromoFromCat(docId, encodedKey, idx) {
        const item = sharedCatalogue.find(c => c.id === docId);
        if (!item || !item.promos) return;
        const key = decodeURIComponent(encodedKey);
        if (!confirm("Supprimer cette promotion ?")) return;
        const promos = JSON.parse(JSON.stringify(item.promos));
        if (!promos[key]) return;
        promos[key].splice(idx, 1);
        if (promos[key].length === 0) delete promos[key];
        fs.collection('global_catalogue').doc(docId).update({ promos: promos });
    }

    let openPromoId = null;
    function togglePromoPanel(docId) {
        openPromoId = (openPromoId === docId) ? null : docId;
        renderCatList();
    }
    
    function addShop() { 
        const n = document.getElementById('inShop').value.trim(); 
        const ensInput = document.getElementById('inEnseigne').value.trim();
        if(n) { 
            const existingGlobal = sharedShops.find(s => s.name.toLowerCase() === n.toLowerCase());
            const enseigne = ensInput || (existingGlobal ? existingGlobal.enseigne : n);

            const existingUser = userDb.shops.find(s => s.name.toLowerCase() === n.toLowerCase());
            if (!existingUser) {
                userDb.shops.push({ id: Date.now(), name: n, enseigne: enseigne, items: [] }); 
            } else {
                existingUser.enseigne = enseigne;
            }

            const docId = n.toLowerCase().replace(/[^a-z0-9]/g, "_");
            fs.collection('global_shops').doc(docId).set({ name: n, enseigne: enseigne }, { merge: true });
            document.getElementById('inShop').value = ""; 
            document.getElementById('inEnseigne').value = "";
            cloudSave(); 
        } 
    }
    
    function addItem(forcedName = null) {
        const n = forcedName || document.getElementById('inItem').value.trim();
        const sId = document.getElementById('selShop').value;
        if(!n || !sId) { if(forcedName) alert("Choisissez un magasin avant !"); return; }
        
        const shop = userDb.shops.find(s => s.id == sId);
        const enseigne = getShopEnseigne(shop);
        const catItem = sharedCatalogue.find(c => c.name.toLowerCase() === n.toLowerCase());
        
        let targetPrice = 0, targetPromo = 0;
        if (catItem && catItem.prices && catItem.prices[shop.name]) targetPrice = catItem.prices[shop.name];
        const activePromo = catItem ? getActivePromo(catItem, shop.name, enseigne) : null;
        if (activePromo) targetPromo = activePromo.price;

        shop.items.push({ id: Date.now(), name: n, qty: 1, price: targetPrice, promo: targetPromo, checked: false });
        if(!catItem) updateSharedCatalogue(n, shop.name, 0);
        
        document.getElementById('inItem').value = ""; document.getElementById('suggestBox').style.display = 'none';
        cloudSave();
    }

    function doSuggest(v) {
        const box = document.getElementById('suggestBox');
        if(v.length < 1) { box.style.display = 'none'; return; }
        const hits = sharedCatalogue.filter(c => c.name.toLowerCase().includes(v.toLowerCase()));
        if(!hits.length) { box.style.display = 'none'; return; }
        
        const currentShopId = document.getElementById('selShop').value;
        const currentShop = userDb.shops.find(s => s.id == currentShopId);
        const currentEnseigne = currentShop ? getShopEnseigne(currentShop) : null;
        
        box.innerHTML = hits.map(h => {
            const sp = currentShop ? getActivePromo(h, currentShop.name, currentEnseigne) : null;
            const shopPrice = sp ? sp.price : ((currentShop && h.prices && h.prices[currentShop.name]) ? h.prices[currentShop.name] : 0);
            return `<div class="s-item" onclick="addItem('${h.name.replace(/'/g, "\\'")}')"><span>${h.name}</span><b${sp ? ' style="color:var(--promo-color)"' : ''}>${shopPrice > 0 ? shopPrice.toFixed(2)+'€' + (sp ? ' 🏷️' : '') : '-- €'}</b></div>`;
        }).join('');
        box.style.display = 'block';
    }

    function edit(sId, iId, task, val) {
        const s = userDb.shops.find(x => x.id == sId);
        const it = s.items.find(x => x.id == iId);
        if(task === 'qty') it.qty = Math.max(0, parseFloat((it.qty + val).toFixed(2)));
        if(task === 'qty_m') it.qty = Math.max(0, parseFloat(val) || 0);
        if(task === 'check') it.checked = !it.checked;
        if(task === 'name') { const newN = prompt("Nom de l'article :", it.name); if(newN && newN.trim()) it.name = newN.trim(); }
        if(task === 'price') { it.price = parseFloat(val) || 0; updateSharedCatalogue(it.name, s.name, it.price); }
        if(task === 'promo') it.promo = parseFloat(val) || 0;
        if(task === 'del') s.items = s.items.filter(x => x.id != iId);
        cloudSave();
    }

    // --- MODALE CATALOGUE ET COMPARATEUR ---
    let openAddListId = null;
    let catToastTimer = null;

    function showCatToast(msg) {
        const toast = document.getElementById('catToast');
        if (!toast) return;
        toast.innerText = msg;
        toast.style.display = 'block';
        clearTimeout(catToastTimer);
        catToastTimer = setTimeout(() => { toast.style.display = 'none'; }, 2500);
    }

    function onCatShopChange(shopName) {
        if (!shopName) return;
        const ens = getShopEnseigne(shopName);
        const ensSelect = document.getElementById('catNewPromoEnseigne');
        if (ensSelect && ens) {
            ensSelect.value = ens;
        }
    }

    function toggleAddListPanel(docId) {
        const availableShops = Array.from(new Set(userDb.shops.map(s => s.name).concat(sharedShops.map(s => s.name))));
        if (availableShops.length === 0) {
            return alert("Ajoute d'abord un magasin sur ton écran principal !");
        }
        if (userDb.shops.length === 1 && sharedShops.length <= 1) {
            return addFromCatToShop(docId, encShop(userDb.shops[0].name));
        }
        openAddListId = (openAddListId === docId) ? null : docId;
        renderCatList();
    }

    function addFromCatToShop(docId, encodedShopName) {
        const c = sharedCatalogue.find(item => item.id === docId);
        if (!c) return;
        const shopName = decodeURIComponent(encodedShopName);

        let shop = userDb.shops.find(s => s.name.toLowerCase() === shopName.toLowerCase());
        if (!shop) {
            shop = { id: Date.now(), name: shopName, enseigne: getShopEnseigne(shopName), items: [] };
            userDb.shops.push(shop);
        }

        const enseigne = getShopEnseigne(shop);
        const targetPrice = (c.prices && c.prices[shop.name]) ? c.prices[shop.name] : 0;
        const activePromo = getActivePromo(c, shop.name, enseigne);
        const targetPromo = activePromo ? activePromo.price : 0;

        shop.items.push({
            id: Date.now(),
            name: c.name,
            qty: 1,
            price: targetPrice,
            promo: targetPromo,
            checked: false
        });

        openAddListId = null;
        cloudSave();
        renderCatList();
        showCatToast(`✅ "${c.name}" ajouté à ${shop.name} !`);
    }

    function toggleCat(show) {
        const m = document.getElementById('modalCat');
        if(show) {
            const shopMap = new Map();
            sharedShops.forEach(s => shopMap.set(s.name, s.enseigne));
            (userDb.shops || []).forEach(s => {
                if (!shopMap.has(s.name)) shopMap.set(s.name, getShopEnseigne(s));
            });

            const shopSelect = document.getElementById('catNewShop');
            shopSelect.innerHTML = '<option value="">Magasin...</option>' +
                Array.from(shopMap.entries())
                    .sort((a, b) => a[0].localeCompare(b[0]))
                    .map(([name, ens]) => {
                        const label = (ens && ens !== name) ? `${name} (${ens})` : name;
                        return `<option value="${esc(name)}">${esc(label)}</option>`;
                    }).join('');

            const ensSelect = document.getElementById('catNewPromoEnseigne');
            ensSelect.innerHTML = '<option value="">Enseigne...</option>' +
                getSharedEnseignes().map(e => `<option value="${esc(e)}">${esc(e)}</option>`).join('');

            const prodList = document.getElementById('catSharedProductsList');
            if (prodList) {
                prodList.innerHTML = sharedCatalogue
                    .slice()
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map(c => `<option value="${esc(c.name)}">`)
                    .join('');
            }
            
            document.getElementById('catSearch').value = "";
            document.getElementById('catNewName').value = "";
            document.getElementById('catNewPrice').value = "";
            document.getElementById('catNewPromoPrice').value = "";
            document.getElementById('catNewPromoFrom').value = "";
            document.getElementById('catNewPromoTo').value = "";
            openPromoId = null;
            openAddListId = null;
            renderCatList();
            m.style.display = 'flex';
        } else {
            openPromoId = null;
            openAddListId = null;
            m.style.display = 'none';
        }
    }

    function addDirectToCat() {
        const n = document.getElementById('catNewName').value.trim();
        const s = document.getElementById('catNewShop').value;
        const pRaw = document.getElementById('catNewPrice').value;
        const p = parseFloat(pRaw);

        const promoEnseigne = document.getElementById('catNewPromoEnseigne').value;
        const promoPrice = parseFloat(document.getElementById('catNewPromoPrice').value);
        const promoFrom = document.getElementById('catNewPromoFrom').value;
        const promoTo = document.getElementById('catNewPromoTo').value;
        const hasPromo = (promoPrice > 0) || promoFrom || promoTo;
        
        if(!n) return alert("Le nom du produit est requis.");

        if (hasPromo) {
            if (!promoEnseigne) return alert("Choisis une enseigne pour la promotion.");
            if (!(promoPrice > 0)) return alert("Indique le prix promo.");
            if (!promoFrom || !promoTo) return alert("Indique la date de début et la date de fin de la promotion.");
            if (promoTo < promoFrom) return alert("La date de fin doit être après la date de début.");
        }

        const docId = n.toLowerCase().replace(/[^a-z0-9]/g, "_");
        fs.collection('global_catalogue').doc(docId).get().then(doc => {
            let pricesObj = doc.exists ? (doc.data().prices || {}) : {};
            let promosObj = doc.exists ? JSON.parse(JSON.stringify(doc.data().promos || {})) : {};
            const finalName = (doc.exists && doc.data().name) ? doc.data().name : n;

            if (s && (pRaw !== "" || !hasPromo)) {
                pricesObj[s] = isNaN(p) ? 0 : p;
            }

            if (hasPromo) {
                if (!promosObj[promoEnseigne]) promosObj[promoEnseigne] = [];
                promosObj[promoEnseigne].push({ price: promoPrice, from: promoFrom, to: promoTo });
            }

            fs.collection('global_catalogue').doc(docId).set({
                name: finalName,
                prices: pricesObj,
                promos: promosObj
            }, { merge: true }).then(() => {
                showCatToast(`✅ "${finalName}" enregistré !`);
            });
        });
        
        document.getElementById('catNewName').value = ""; 
        document.getElementById('catNewPrice').value = "";
        document.getElementById('catNewPromoPrice').value = "";
        document.getElementById('catNewPromoFrom').value = "";
        document.getElementById('catNewPromoTo').value = "";
    }

    function renderCatList() {
        const b = document.getElementById('catBody');
        const searchInput = document.getElementById('catSearch').value.toLowerCase();
        
        b.innerHTML = "";
        
        let filteredList = sharedCatalogue;
        if(searchInput) {
            filteredList = sharedCatalogue.filter(c => c.name.toLowerCase().includes(searchInput));
        }

        if (filteredList.length === 0) {
            b.innerHTML = "<div style='text-align:center; padding:20px; color:#999;'>Aucun article trouvé.</div>";
            return;
        }

        const allKnownShops = Array.from(new Set(sharedShops.map(s => s.name).concat((userDb.shops || []).map(s => s.name))));

        filteredList.sort((a,b) => a.name.localeCompare(b.name)).forEach((c) => {
            const pricesObj = c.prices || {};
            const promosObj = c.promos || {};

            // Tous les magasins ayant un prix enregistré OU appartenant à une enseigne en promo active
            const shopsSet = new Set(Object.keys(pricesObj));
            const coveredEnseignes = new Set();
            allKnownShops.forEach(shopName => {
                const ens = getShopEnseigne(shopName);
                if (getActivePromo(c, shopName, ens)) {
                    shopsSet.add(shopName);
                    coveredEnseignes.add(ens);
                }
            });
            const shops = Array.from(shopsSet);

            const eff = {};
            shops.forEach(shop => {
                const ens = getShopEnseigne(shop);
                const ap = getActivePromo(c, shop, ens);
                eff[shop] = ap ? ap.price : (pricesObj[shop] || 0);
            });

            // Enseignes en promo sans magasin rattaché
            const orphanPromoEnseignes = Object.keys(promosObj).filter(ens => {
                if (coveredEnseignes.has(ens) || shopsSet.has(ens)) return false;
                return getActivePromo(c, ens, ens) !== null;
            });

            let minPrice = Infinity;
            shops.forEach(shop => {
                if(eff[shop] > 0 && eff[shop] < minPrice) minPrice = eff[shop];
            });
            orphanPromoEnseignes.forEach(ens => {
                const ap = getActivePromo(c, ens, ens);
                if (ap && ap.price > 0 && ap.price < minPrice) minPrice = ap.price;
            });

            let pricesHtml = shops.map(shop => {
                const ens = getShopEnseigne(shop);
                const ap = getActivePromo(c, shop, ens);
                const p = eff[shop];
                if(!(p > 0)) return '';
                const isMin = (p === minPrice);
                const style = isMin ? 'color:var(--primary); font-weight:bold;' : 'color:#555;';
                const badge = isMin ? ' <span style="background:var(--primary); color:white; padding:2px 5px; border-radius:4px; font-size:0.6rem; margin-left:4px;">Moins cher</span>' : '';
                const quickAddBtn = `<button onclick="addFromCatToShop('${c.id}', '${encShop(shop)}')" title="Ajouter à la liste ${esc(shop)}" style="margin-left:6px; background:var(--primary); color:white; border:none; border-radius:4px; padding:2px 6px; font-size:0.7rem; font-weight:bold; cursor:pointer;">+ 🛒</button>`;

                if (ap) {
                    const normal = pricesObj[shop] > 0 ? ` <s style="color:#999; font-weight:normal;">${pricesObj[shop].toFixed(2)}€</s>` : '';
                    const ensTag = (ens && ens !== shop) ? ` (${esc(ens)})` : '';
                    return `<li style="margin-bottom:4px; ${style}">${esc(shop)}${ensTag} : <span style="color:var(--promo-color);">${p.toFixed(2)}€</span>${normal} <span style="background:var(--promo-color); color:white; padding:2px 5px; border-radius:4px; font-size:0.6rem;">🏷️ Promo jusqu'au ${fmtDate(ap.to)}</span>${badge}${quickAddBtn}</li>`;
                }
                return `<li style="margin-bottom:4px; ${style}">${esc(shop)} : ${p.toFixed(2)}€${badge}${quickAddBtn}</li>`;
            }).join('');

            pricesHtml += orphanPromoEnseignes.map(ens => {
                const ap = getActivePromo(c, ens, ens);
                if (!ap) return '';
                const isMin = (ap.price === minPrice);
                const style = isMin ? 'color:var(--primary); font-weight:bold;' : 'color:#555;';
                const badge = isMin ? ' <span style="background:var(--primary); color:white; padding:2px 5px; border-radius:4px; font-size:0.6rem; margin-left:4px;">Moins cher</span>' : '';
                return `<li style="margin-bottom:4px; ${style}">Enseigne ${esc(ens)} : <span style="color:var(--promo-color);">${ap.price.toFixed(2)}€</span> <span style="background:var(--promo-color); color:white; padding:2px 5px; border-radius:4px; font-size:0.6rem;">🏷️ Promo jusqu'au ${fmtDate(ap.to)}</span>${badge}</li>`;
            }).join('');

            // Sélecteur de magasin pour ajout à la liste
            let addListPanel = '';
            if (openAddListId === c.id) {
                const shopBtns = allKnownShops.map(s =>
                    `<button onclick="addFromCatToShop('${c.id}', '${encShop(s)}')" style="background:var(--primary); color:white; border:none; border-radius:5px; padding:5px 10px; font-size:0.78rem; font-weight:bold; cursor:pointer;">+ ${esc(s)}</button>`
                ).join('');
                addListPanel = `<div style="margin-top:8px; padding:8px; background:#eafaf1; border:1px solid var(--primary); border-radius:6px;">
                    <div style="font-size:0.72rem; font-weight:bold; color:var(--primary); margin-bottom:6px;">Ajouter "${esc(c.name)}" dans quel magasin ?</div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">${shopBtns}</div>
                </div>`;
            }

            // Panneau de gestion des promotions par enseigne
            let promoPanel = '';
            if (openPromoId === c.id) {
                const rows = [];
                Object.keys(promosObj).forEach(ensKey => {
                    (promosObj[ensKey] || []).forEach((p, i) => rows.push({ enseigne: ensKey, idx: i, p: p }));
                });
                rows.sort((a, b) => a.p.from.localeCompare(b.p.from));
                const statusLabel = { active: ['En cours', 'var(--primary)'], future: ['À venir', 'var(--blue)'], past: ['Terminée', '#999'] };
                const rowsHtml = rows.map(r => {
                    const st = statusLabel[promoStatus(r.p)];
                    return `<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:4px 0; border-bottom:1px dashed #ddd; font-size:0.78rem;">
                        <span><b>${esc(r.enseigne)}</b> : <b>${r.p.price.toFixed(2)}€</b> · du ${fmtDate(r.p.from)} au ${fmtDate(r.p.to)} <span style="color:${st[1]}; font-weight:bold;">(${st[0]})</span></span>
                        <button onclick="delPromoFromCat('${c.id}', '${encShop(r.enseigne)}', ${r.idx})" style="border:none; background:none; color:var(--danger); cursor:pointer;">✕</button>
                    </div>`;
                }).join('');
                const enseigneOptions = '<option value="">Enseigne...</option>' + getSharedEnseignes().map(e => `<option value="${esc(e)}">${esc(e)}</option>`).join('');
                promoPanel = `<div style="margin-top:8px; padding:8px; background:#f6f0fa; border:1px solid var(--promo-color); border-radius:6px;">
                    <div style="font-size:0.75rem; font-weight:bold; color:var(--promo-color); margin-bottom:5px;">🏷️ Promotions par enseigne</div>
                    ${rowsHtml || '<div style="font-size:0.75rem; color:#999; padding:4px 0;">Aucune promotion enregistrée.</div>'}
                    <div style="display:flex; gap:5px; flex-wrap:wrap; margin-top:8px;">
                        <select id="promoEnseigne-${c.id}" style="flex:2; min-width:110px; padding:6px; border:1px solid #ccc; border-radius:4px;">${enseigneOptions}</select>
                        <input type="number" id="promoPrice-${c.id}" placeholder="Prix promo" step="0.01" style="flex:1; min-width:80px; max-width:90px; padding:6px; border:1px solid #ccc; border-radius:4px;">
                    </div>
                    <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center; margin-top:5px; font-size:0.72rem;">
                        <label>Du</label><input type="date" id="promoFrom-${c.id}" style="padding:5px; border:1px solid #ccc; border-radius:4px;">
                        <label>au</label><input type="date" id="promoTo-${c.id}" style="padding:5px; border:1px solid #ccc; border-radius:4px;">
                        <button class="btn btn-ok" onclick="addPromoToCat('${c.id}')" style="height:32px; padding:4px 12px;">Ajouter</button>
                    </div>
                </div>`;
            }

            b.innerHTML += `<div style="padding:12px 10px; border-bottom:1px solid #eee;">
                <div style="font-weight:bold; color:var(--dark); display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
                    <span style="font-size:1.05rem;">${c.name}</span>
                    <span style="display:flex; gap:4px; align-items:center;">
                        <button onclick="toggleAddListPanel('${c.id}')" style="color:var(--primary); border:1px solid var(--primary); background:#eafaf1; border-radius:4px; cursor:pointer; font-size:0.75rem; font-weight:bold; padding:3px 7px;">🛒 + Liste</button>
                        <button onclick="togglePromoPanel('${c.id}')" style="color:var(--promo-color); border:none; background:none; cursor:pointer; font-size:0.8rem; padding:4px;">🏷️ Promos</button>
                        <button onclick="delCatItem('${c.id}')" style="color:var(--danger); border:none; background:none; cursor:pointer; font-size:0.85rem; padding:4px;">🗑️</button>
                    </span>
                </div>
                <ul style="margin:8px 0 0 15px; padding:0; font-size:0.85rem; list-style-type:square;">
                    ${pricesHtml || '<li style="color:#999;">Aucun prix enregistré</li>'}
                </ul>
                ${addListPanel}
                ${promoPanel}
            </div>`;
        });
    }

    function delCatItem(docId) {
        if(confirm("Attention : Supprimer définitivement cet article du catalogue pour tout le monde ?")) {
            fs.collection('global_catalogue').doc(docId).delete();
        }
    }

    // --- RENDU PRINCIPAL ---
    const closedShops = new Set();

    function clearShop(sId) { if(confirm("Vider ce magasin ?")) { userDb.shops.find(x => x.id == sId).items = []; cloudSave(); } }
    function delShop(id) { if(confirm("Supprimer ce magasin ?")) { closedShops.delete(String(id)); userDb.shops = userDb.shops.filter(s => s.id != id); cloudSave(); } }
    function clearAll() { if(confirm("Vider toutes les listes ?")) { userDb.shops.forEach(s => s.items = []); cloudSave(); } }

    function render() {
        const zone = document.getElementById('contentZone');
        const scrollPos = zone.scrollTop;
        const sel = document.getElementById('selShop');
        const curS = sel.value;
        zone.innerHTML = "";
        sel.innerHTML = userDb.shops.length ? "" : '<option value="">Magasin...</option>';
        document.getElementById('inBudget').value = userDb.budget || 0;

        let tG = 0, cG = 0;
        userDb.shops.forEach(s => {
            const opt = document.createElement('option'); opt.value = s.id; opt.textContent = s.name; if(s.id == curS) opt.selected = true; sel.appendChild(opt);
            let sSum = 0, sCheck = 0;
            let itemsHtml = s.items.map(it => {
                const activePrice = (it.promo > 0) ? it.promo : it.price;
                const sub = it.qty * activePrice;
                tG += sub; if(it.checked) cG += sub; sSum += sub; if(it.checked) sCheck += sub;
                const isMobile = window.innerWidth < 750;

                const tools = `
                    <div class="qty-ctrl"><button class="btn-q" onclick="edit(${s.id}, ${it.id}, 'qty', -1)">-</button><input type="number" step="any" class="in-q" value="${it.qty}" onchange="edit(${s.id}, ${it.id}, 'qty_m', this.value)"><button class="btn-q" onclick="edit(${s.id}, ${it.id}, 'qty', 1)">+</button></div>
                    <div style="display:flex; flex-direction:column;"><label style="font-size:0.45rem; color:#999">Magasin (${s.name})</label><input type="number" class="in-p" value="${it.price||''}" onblur="edit(${s.id}, ${it.id}, 'price', this.value)"></div>
                    <div style="display:flex; flex-direction:column;"><label style="font-size:0.45rem; color:var(--promo-color)">Promo</label><input type="number" class="in-p in-promo" value="${it.promo||''}" onblur="edit(${s.id}, ${it.id}, 'promo', this.value)"></div>
                    <div class="row-total">${sub.toFixed(2)}€</div>`;

                if(!isMobile) {
                    return `<div class="item-row ${it.checked ? 'is-checked' : ''}">
                        <input type="checkbox" ${it.checked ? 'checked' : ''} onchange="edit(${s.id}, ${it.id}, 'check')">
                        <div class="name" onclick="edit(${s.id}, ${it.id}, 'name')">${it.name}</div>
                        ${tools}
                        <button class="btn-del" onclick="edit(${s.id}, ${it.id}, 'del')">✕</button>
                    </div>`;
                } else {
                    return `<div class="item-row ${it.checked ? 'is-checked' : ''}">
                        <div class="mobile-top-line">
                            <input type="checkbox" ${it.checked ? 'checked' : ''} onchange="edit(${s.id}, ${it.id}, 'check')">
                            <div class="name" onclick="edit(${s.id}, ${it.id}, 'name')">${it.name}</div>
                            <button class="btn-del" onclick="edit(${s.id}, ${it.id}, 'del')">✕</button>
                        </div>
                        <div class="mobile-bottom-line">${tools}</div>
                    </div>`;
                }
            }).join('');

            const isClosed = closedShops.has(String(s.id));
            const ens = getShopEnseigne(s);
            const hasDistinctEns = (ens && ens !== s.name);
            const ensBadge = hasDistinctEns
                ? `<span class="enseigne-badge" onclick="editShopEnseigne(${s.id})" title="Modifier l'enseigne">🏢 ${esc(ens)}</span>`
                : `<span class="enseigne-badge enseigne-unset" onclick="editShopEnseigne(${s.id})" title="Définir l'enseigne">+ Enseigne</span>`;

            zone.innerHTML += `<div class="shop-area" id="shopArea-${s.id}">
                                    <div class="shop-title-bar">
                                        <div><strong>${esc(s.name)}</strong>${ensBadge}</div>
                                        <div style="display:flex; gap:5px; align-items:center;">
                                            <div class="badge bg-gray">${sSum.toFixed(2)}€</div>
                                            <div class="badge bg-green">🛒 ${sCheck.toFixed(2)}€</div>
                                            <button onclick="clearShop(${s.id})" style="background:none; border:none; color:var(--orange); cursor:pointer; font-size:1.1rem">🗑️</button>
                                            <button class="btn-del" style="font-size:1rem" onclick="delShop(${s.id})">✕</button>
                                            <div class="accordion">
                                                <button class="accordion-button" onclick="toggleShopView(${s.id})">☰</button>
                                            </div>
                                        </div>
                                    </div>
                                    <div class="shop-items ${isClosed ? 'hidden' : ''}" id="shopItems-${s.id}">
                                        <div>${itemsHtml || '<div style="padding:15px; text-align:center; color:#999; font-size:0.8rem;">Vide</div>'}</div>
                                    </div>
                                </div>`;
        });
        const rem = userDb.budget - cG; document.getElementById('outTotal').innerText = tG.toFixed(2) + " €"; document.getElementById('outChecked').innerText = cG.toFixed(2) + " €";
        const oR = document.getElementById('outRest'); oR.innerText = rem.toFixed(2) + " €"; oR.style.color = rem < 0 ? "red" : "#2ecc71";
        zone.scrollTop = scrollPos;
    }

    function toggleShopView(shopId) {
        const idStr = String(shopId);
        const shopArea = document.getElementById(`shopItems-${shopId}`);
        if (!shopArea) return;
        const isNowHidden = shopArea.classList.toggle('hidden');
        if (isNowHidden) {
            closedShops.add(idStr);
        } else {
            closedShops.delete(idStr);
        }
    }

    function toggleShops() {
        const shopAreas = document.querySelectorAll('.shop-area');
        shopAreas.forEach(area => area.style.display = area.style.display === 'none' ? 'block' : 'none');
    }

    function toggleAccordion(button) {
        const shopId = button.closest('.shop-area').id.replace('shopArea-', '');
        toggleShopView(shopId);
    }
