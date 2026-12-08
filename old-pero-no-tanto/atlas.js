let ProjectOpen = false;

(()=> {
    const $=id=>document.getElementById(id);
    const colors=['#78956d', '#8a9fb3', '#c49b69', '#a78bb4', '#75a5a0', '#c77f70', '#b4a45f', '#7f8fb8'];
    let state= {
        title: 'Untitled world',image:null,imageName: '',imageWidth:1000,imageHeight:700,countries:[],cities:[]
    }
    ;
    let mode= 'select',draft=[],hoverCountry=null,selectedCountry=null,selectedCity=null,cityPlacement=null,saveTimer,zoomFactor=1,fitWidth=0,fitHeight=0,editingCountryBorders=null,editingCityLocation=null,panX=0,panY=0;
    const uid=()=>Math.random().toString(36).slice(2,10);

    function save() {
        try {
            localStorage.setItem('atlas-worldbuilding-project',JSON.stringify(state));
            $('saveStatus').textContent= 'Saved in this browser';
        } catch(e) {
            $('saveStatus').textContent= 'Export to save project';
        }
    }

    function scheduleSave() {
        $('saveStatus').textContent= 'Saving…';
        clearTimeout(saveTimer);
        saveTimer=setTimeout(save,250);
    }

    function toast(msg) {
        const old=document.querySelector('.toast');
        if(old)old.remove();
        const t=document.createElement('div');
        t.className= 'toast';
        t.textContent=msg;
        $('stage').appendChild(t);
        setTimeout(()=>t.remove(),2400);
    }

    function esc(s) {
        return String(s?? '').replace(/[&<>"']/g,c=>( {
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }
        [c]));
    }

    function setMode(m) {
        mode=m;
        draft=[];
        hoverCountry=null;
        ['selectTool', 'countryTool', 'cityTool'].forEach((id,i)=>$(id).classList.toggle('active',['select', 'country', 'city'][i]===m));
        $('overlay').classList.toggle('mode-country',m=== 'country');
        $('clearSelectionBtn').hidden=m!== 'country';
        $('modeStatus').textContent=( {
            select: 'EXPLORE MODE',country: 'DRAW COUNTRY',city: 'PLACE CITY'
        }
        )[m];
        $('mapSubtitle').textContent=( {
            select: 'Select a country to reveal its places',country: 'Click around a border, then close the shape',city: 'Choose a country, then click a location'
        }
        )[m];
        render();
    }

    function openModal(title,subtitle,body,actions) {
        $('modalRoot').innerHTML= `<div class="modal-backdrop"><div class="modal"><div class="modal-head"><h2>${esc(title)}</h2><p>${esc(subtitle)}</p></div><div class="modal-body">${body}</div><div class="modal-footer">${actions}</div></div></div>`;
    }

    function closeModal() {
        $('modalRoot').innerHTML= '';
    }

    function saveCountry(points, editing) {
        const name=$('countryName').value.trim();

        if(!name) {
            $('countryName').focus();
            return;
        }

        if(editing) {
            editing.points=points;
            editing.name=name;
            editingCountryBorders=null;
            selectedCountry=editing.id;
        } else {
            state.countries.push( {
                id:uid(),name,description:$('countryDesc').value.trim(),points,
                color:colors[state.countries.length%colors.length]
            }
            );
            selectedCountry=state.countries.at(-1).id;
        }

        scheduleSave();
        closeModal();
        setMode('select');
        renderLists();
        render();

        if(selectedCountry)showCountry(selectedCountry);

        toast( `${name} saved`);
    }

    function promptCountry(points) {
        const editing=editingCountryBorders?state.countries.find(c=>c.id===editingCountryBorders):null;

        openModal(
            editing? 'Update country borders': 'Name this country',
            editing? 'Confirm the revised outline.': 'Give this territory a name and description.',
            `<div class="field"><label for="countryName">COUNTRY NAME</label><input id="countryName" 
                value="${esc(editing?.name||'')}" placeholder="e.g. The Verdant Dominion" maxlength="90" 
                ${editing?'':'autofocus'}></div>${editing?'':`<div class= "field"><label for= "countryDesc">
            DESCRIPTION</label><textarea id= "countryDesc" placeholder= "History, culture, geography, politics…">
            </textarea></div> `}`,
            `<button id="cancelModal">Cancel</button><button class="primary" id="saveCountry">${editing?'Save borders':
            'Create country'}</button>`);

        $('cancelModal').onclick=()=> {
            editingCountryBorders=null;
            closeModal();
            draft=[];
            render();
        }
        ;

        $('saveCountry').onclick=()=>saveCountry(points, editing);

        $('countryName').addEventListener('keydown',e=> {
            if(e.key=== 'Enter')$('saveCountry').click();
        }
        );
    }

    function promptCity(countryId,pos) {
        const country=state.countries.find(c=>c.id===countryId);
        if(!country)return;

        openModal('Add a place', `Create a city in ${esc(country.name)}.`, `<div class="field"><label for="cityName">CITY NAME</label><input id="cityName" placeholder="e.g. Hollowmere" maxlength="90"></div><div class="field"><label for="cityDesc">DESCRIPTION</label><textarea id="cityDesc" placeholder="History, atmosphere, notable characters, secrets…"></textarea></div>`, `<button id="cancelModal">Cancel</button><button class="primary" id="saveCity">Place city</button>`);

        $('cancelModal').onclick=closeModal;
        $('saveCity').onclick=()=> {
            const name=$('cityName').value.trim(),description=$('cityDesc').value.trim();

            if(!name) {
                $('cityName').focus();
                return;
            }

            state.cities.push( {
                id:uid(),countryId,name,description,x:pos.x,y:pos.y
            }
            );

            selectedCountry=countryId;
            selectedCity=null;
            scheduleSave();
            closeModal();
            setMode('select');
            renderLists();
            render();
            toast( `${name} placed on the map`);
        }
        ;

        $('cityName').focus();
    }

    function svgEl(tag,attrs= {
    }
    ,text) {
        const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
        Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,v));
        if(text!==undefined)el.textContent=text;
        return el;
    }

    function render() {
        const svg=$('overlay');
        svg.innerHTML= '';
        if(!state.image)return;
        svg.setAttribute('viewBox', '0 0 100 100');
        svg.setAttribute('preserveAspectRatio', 'none');

        state.countries.forEach(c=> {
            if(typeof c.description!== 'string')c.description= '';
            const active=selectedCountry===c.id,hover=hoverCountry===c.id;
            const pts=c.points.map(p=> `${p.x},${p.y}`).join(' ');

            const poly=svgEl('polygon', {
                points:pts,class: 'country-shape'+(active? ' selected': '')+(hover? ' hovered': ''),fill:c.color, 'fill-opacity':active? '.28': '.13', 'data-id':c.id
            }
            );

            poly.style.fill=active? 'rgba(110,158,98,.36)':c.color+ '30';
            poly.style.stroke=c.color;

            poly.addEventListener('mouseenter',()=> {
                if(mode!== 'select')return;

                hoverCountry=c.id;
                poly.classList.add('hovered');
                poly.style.fill= 'rgba(110,158,98,.43)';

                if(!$('countryHoverLabel')) {
                    const top=Math.min(...c.points.map(p=>p.y));
                    const anchor=c.points.find(p=>p.y===top)||c.points[0];

                    const label=svgEl('text', {
                        id: 'countryHoverLabel',x:anchor.x,y:Math.max(3,anchor.y-2),class: 'country-label'
                    }
                    ,c.name);

                    label.style.fontSize= `${Math.max(2.7,7*100/Math.max(1,$('mapFrame').clientWidth))}px`;

                    const frame=$('mapFrame');
                    const labelScale=frame.clientHeight/Math.max(1,frame.clientWidth);

                    label.setAttribute('transform', `translate(${anchor.x} ${Math.max(3,anchor.y-2)}) scale(${labelScale},1) translate(${-anchor.x} ${-Math.max(3,anchor.y-2)})`);

                    svg.appendChild(label);
                }
            });

            poly.addEventListener('mouseleave',()=> {
                if(hoverCountry===c.id)hoverCountry=null;
                poly.classList.remove('hovered');
                poly.style.fill=selectedCountry===c.id? 'rgba(110,158,98,.36)':c.color+ '30';
                $('countryHoverLabel')?.remove();
            });

            poly.addEventListener('click',e=> {
                e.stopPropagation();

                if(mode=== 'country')return;

                if(mode=== 'city') {
                    const pos=mapPositionFromEvent(e);
                    selectedCountry=c.id;
                    selectedCity=null;

                    if(cityPlacement?.countryId===c.id) {
                        promptCity(c.id,pos);
                    } else {
                        cityPlacement= {
                            countryId:c.id
                        }
                        ;
                        toast( `Now click the location for a city in ${c.name}`);
                    }

                    return;
                }

                hoverCountry=null;
                $('countryHoverLabel')?.remove();
                selectedCountry=c.id;
                selectedCity=null;
                render();
                renderLists();
                $('selectionStatus').textContent=c.name;
                showCountry(c.id);
            });

            svg.appendChild(poly);
        });

        if(mode=== 'country'&&draft.length) {
            svg.appendChild(svgEl('polyline', {
                points:draft.map(p=> `${p.x},${p.y}`).join(' '),fill: 'rgba(100,130,90,.13)',stroke: '#526c54', 'stroke-width': '2', 'stroke-dasharray': '5 4', 'vector-effect': 'non-scaling-stroke'
            }
            ));

            draft.forEach(p=>svg.appendChild(svgEl('circle', {
                cx:p.x,cy:p.y,r:.4,fill: '#fff',stroke: '#526c54', 'stroke-width':2, 'vector-effect': 'non-scaling-stroke'
            }
            )));
        }

        if(selectedCountry&&mode=== 'select') {
            state.cities.filter(c=>c.countryId===selectedCountry).forEach(c=> {
                const g=svgEl('g', {
                    class: 'city-pin', 'data-id':c.id
                }
                );

                g.appendChild(svgEl('path', {
                    d: `M ${c.x} ${c.y-0.5} C ${c.x-0.8} ${c.y-1.5}, ${c.x-0.8} ${c.y-2.8}, ${c.x} ${c.y-2.8} C ${c.x+0.8} ${c.y-2.8}, ${c.x+0.8} ${c.y-1.5}, ${c.x} ${c.y-0.5} Z`,class: 'pin-shadow',transform: 'translate(0 0)'
                }
                ));

                g.appendChild(svgEl('circle', {
                    cx:c.x,cy:c.y-1.8,r:.35,class: 'pin-dot'
                }
                ));

                const cityLabel=svgEl('text', {
                    x:c.x+1.4,y:c.y-1.5,class: 'city-label'
                }
                ,c.name);

                cityLabel.style.fontSize= `${Math.max(2.7,7*100/Math.max(1,$('mapFrame').clientWidth))}px`;

                const frame=$('mapFrame');
                const labelScale=frame.clientHeight/Math.max(1,frame.clientWidth);

                cityLabel.setAttribute('transform', `translate(${c.x+1.4} ${c.y-1.5}) scale(${labelScale},1) translate(${-c.x-1.4} ${-(c.y-1.5)})`);

                g.appendChild(cityLabel);

                g.addEventListener('click',e=> {
                    e.stopPropagation();
                    selectedCity=c.id;
                    showCity(c.id);
                });

                svg.appendChild(g);
            });
        }
    }

    function renderLists() {
        $('countryCount').textContent=state.countries.length;
        $('cityCount').textContent=state.cities.length;
        $('countryList').innerHTML=state.countries.length?state.countries.map(c=> `<button class="list-item" data-country="${c.id}"><span class="swatch" style="background:${c.color}"></span><span class="item-name">${esc(c.name)}</span><span class="item-meta">${state.cities.filter(x=>x.countryId===c.id).length}</span></button>`).join(''): '<div class="empty-list">Your countries will appear here once you draw them.</div>';
        $('cityList').innerHTML=state.cities.length?state.cities.map(c=> `<button class="list-item" data-city="${c.id}"><span class="swatch" style="background:#c5a46d;border-radius:50%"></span><span class="item-name">${esc(c.name)}</span></button>`).join(''): '<div class="empty-list">Cities are grouped under their country.</div>';

        document.querySelectorAll('[data-country]').forEach(b=>b.onclick=()=> {
            selectedCountry=b.dataset.country;
            selectedCity=null;
            hoverCountry=null;
            setMode('select');
            render();
            $('selectionStatus').textContent=state.countries.find(c=>c.id===selectedCountry)?.name|| 'No country selected';
            showCountry(selectedCountry);
        }
        );

        document.querySelectorAll('[data-city]').forEach(b=>b.onclick=()=> {
            const c=state.cities.find(x=>x.id===b.dataset.city);
            if(c) {
                selectedCountry=c.countryId;
                render();
                showCity(c.id);
            }
        });
    }

    function showCountry(id) {
        const c=state.countries.find(x=>x.id===id);
        if(!c)return;

        selectedCountry=id;
        selectedCity=null;
        $('inspector').classList.remove('hidden');

        $('inspector').innerHTML= `<div class="panel-head"><div><div class="eyebrow">COUNTRY</div><h2>${esc(c.name)}</h2></div><button class="close" id="closeInspector" aria-label="Close">×</button></div><div class="panel-body"><div class="eyebrow" style="font-size:10px;letter-spacing:.12em;color:#81877a;font-weight:750;margin-bottom:10px">OVERVIEW</div><div class="description">${esc(c.description||'No description yet. Choose Edit details to add one.')}</div><div class="helper" style="margin-top:18px">${state.cities.filter(x=>x.countryId===id).length} cities</div></div><div class="panel-actions"><button id="editCountryBorders">Edit borders</button><button id="editCountryDetails">Edit details</button><button id="deleteCountry">Delete</button></div>`;

        $('closeInspector').onclick=closeInspector;

        $('editCountryBorders').onclick=()=> {
            editingCountryBorders=id;
            draft=[];
            setMode('country');
            toast('Redraw the outline: click at least three points, then click the first point to save');
        }
        ;

        $('editCountryDetails').onclick=()=>editCountryDetails(c);

        $('deleteCountry').onclick=()=> {
            if(confirm( `Delete ${c.name} and its cities?`)) {
                state.countries=state.countries.filter(x=>x.id!==id);
                state.cities=state.cities.filter(x=>x.countryId!==id);
                selectedCountry=null;
                closeInspector();
                scheduleSave();
                renderLists();
                render();
            }
        }
        ;

        requestAnimationFrame(()=>centerCountryInVisibleMap(c));
    }

    function editCountryDetails(c) {
        $('inspector').innerHTML= `<div class="panel-head"><div><div class="eyebrow">EDIT COUNTRY</div><h2>Country details</h2></div><button class="close" id="closeInspector">×</button></div><div class="panel-body"><div class="field"><label>NAME</label><input id="editCountryName" value="${esc(c.name)}"></div><div class="field"><label>DESCRIPTION</label><textarea id="editCountryDesc">${esc(c.description||'')}</textarea></div></div><div class="panel-actions"><button id="cancelCountryEdit">Cancel</button><button class="primary" id="saveCountryEdit">Save changes</button></div>`;

        $('closeInspector').onclick=closeInspector;
        $('cancelCountryEdit').onclick=()=>showCountry(c.id);

        $('saveCountryEdit').onclick=()=> {
            const name=$('editCountryName').value.trim();
            if(!name)return;

            c.name=name;
            c.description=$('editCountryDesc').value.trim();
            scheduleSave();
            renderLists();
            render();
            showCountry(c.id);
        }
        ;
    }

    function showCity(id) {
        const c=state.cities.find(x=>x.id===id);
        if(!c)return;

        selectedCity=id;
        const country=state.countries.find(x=>x.id===c.countryId);

        $('inspector').classList.remove('hidden');

        $('inspector').innerHTML= `<div class="panel-head"><div><div class="eyebrow">PLACE / ${esc(country?.name||'Unknown country')}</div><h2>${esc(c.name)}</h2></div><button class="close" id="closeInspector" aria-label="Close">×</button></div><div class="panel-body"><div class="eyebrow" style="font-size:10px;letter-spacing:.12em;color:#81877a;font-weight:750;margin-bottom:10px">FIELD NOTES</div><div class="description">${esc(c.description||'No description yet. Edit this place to add your notes.')}</div></div><div class="panel-actions" aria-label="City actions"><button id="editCityLocation">Edit location</button><button id="editCity">Edit details</button><button id="deleteCity">Delete</button></div>`;

        $('closeInspector').onclick=closeInspector;
        $('editCity').onclick=()=>editCity(c);

        $('editCityLocation').onclick=()=> {
            editingCityLocation=id;
            selectedCountry=c.countryId;
            setMode('city');
            toast('Click the new location for this city');
        }
        ;

        $('deleteCity').onclick=()=> {
            if(confirm( `Delete ${c.name}?`)) {
                state.cities=state.cities.filter(x=>x.id!==id);
                selectedCity=null;
                closeInspector();
                scheduleSave();
                renderLists();
                render();
            }
        }
        ;
    }

    function closeInspector() {
        $('inspector').classList.add('hidden');
        selectedCity=null;
    }

    function editCity(c) {
        $('inspector').innerHTML= `<div class="panel-head"><div><div class="eyebrow">EDIT PLACE</div><h2>Update details</h2></div><button class="close" id="closeInspector">×</button></div><div class="panel-body"><div class="field"><label>NAME</label><input id="editName" value="${esc(c.name)}"></div><div class="field"><label>DESCRIPTION</label><textarea id="editDesc">${esc(c.description)}</textarea></div></div><div class="panel-actions"><button id="cancelEdit">Cancel</button><button class="primary" id="saveEdit">Save changes</button></div>`;

        $('closeInspector').onclick=closeInspector;
        $('cancelEdit').onclick=()=>showCity(c.id);

        $('saveEdit').onclick=()=> {
            const name=$('editName').value.trim();
            if(!name)return;

            c.name=name;
            c.description=$('editDesc').value.trim();
            scheduleSave();
            renderLists();
            render();
            showCity(c.id);
        }
        ;
    }

    function setImage(data,name) {
        const img=new Image();

        img.onload=()=> {
            state.image=data;
            state.imageName=name;
            state.imageWidth=img.naturalWidth;
            state.imageHeight=img.naturalHeight;
            state.title=name.replace(/\.[^.]+$/, '')|| 'Untitled world';

            $('mapImage').src=data;
            $('mapFrame').style.display= 'block';
            $('blankState').style.display= 'none';
            $('mapTitle').textContent=state.title;
            $('overlay').setAttribute('viewBox', '0 0 100 100');
            $('overlay').setAttribute('preserveAspectRatio', 'none');

            zoomFactor=1;
            fitMap();
            scheduleSave();
            render();
        }
        ;

        img.src=data;
    }

    $('mapFile').onchange=e=> {
        const file=e.target.files[0];
        if(!file)return;
        if(!file.type.startsWith('image/'))return toast('Please choose an image file');

        const reader=new FileReader();

        reader.onload=()=> {
            state.countries=[];
            state.cities=[];
            selectedCountry=null;
            closeInspector();
            setImage(reader.result,file.name);
            renderLists();
        }
        ;

        reader.readAsDataURL(file);
        e.target.value= '';
    }
    ;

    $('importBtn').onclick=$('blankImport').onclick=()=>$('mapFile').click();

    $('selectTool').onclick=()=> {
        cityPlacement=null;
        setMode('select');
    }
    ;

    $('countryTool').onclick=()=> {
        if(!state.image)return toast('Import a map image first');
        cityPlacement=null;
        setMode('country');
        toast('Click at least three points, then click the first point to close');
    }
    ;

    $('cityTool').onclick=()=> {
        if(!state.countries.length)return toast('Draw a country first');
        setMode('city');
        toast('Choose a country, then click inside it');
    }
    ;

    function mapPositionFromEvent(e) {
        const svg=$('overlay');
        const point=svg.createSVGPoint();
        point.x=e.clientX;
        point.y=e.clientY;
        const matrix=svg.getScreenCTM();

        if(matrix) {
            const p=point.matrixTransform(matrix.inverse());

            return {
                x:Math.max(0,Math.min(100,p.x)),
                y:Math.max(0,Math.min(100,p.y))
            }
            ;
        }

        const r=svg.getBoundingClientRect();

        return {
            x:Math.max(0,Math.min(100,(e.clientX-r.left)/r.width*100)),
            y:Math.max(0,Math.min(100,(e.clientY-r.top)/r.height*100))
        }
        ;
    }

    // Relocation is handled during capture so clicking a country polygon or empty map
    // space follows the same path, and the click cannot accidentally start city creation.
    $('overlay').addEventListener('click',e=> {
        if(mode!== 'city'||!editingCityLocation||!state.image)return;

        const city=state.cities.find(c=>c.id===editingCityLocation);
        if(!city)return;

        const country=state.countries.find(c=>c.id===city.countryId);
        const pos=mapPositionFromEvent(e);

        if(!country||!inside(pos,country.points)) {
            e.preventDefault();
            e.stopImmediatePropagation();
            toast('Choose a location inside this city’s country');
            return;
        }

        city.x=pos.x;
        city.y=pos.y;
        selectedCountry=city.countryId;
        selectedCity=city.id;
        editingCityLocation=null;
        cityPlacement=null;
        e.preventDefault();
        e.stopImmediatePropagation();
        scheduleSave();
        render();
        showCity(city.id);
        toast('City location updated');
    }
    ,true);

    $('overlay').addEventListener('click',e=> {
        if(!state.image)return;

        const pos=mapPositionFromEvent(e);

        if(mode=== 'country') {
            if(draft.length>=3&&Math.hypot(pos.x-draft[0].x,pos.y-draft[0].y)<3) {
                promptCountry(draft.slice());
                return;
            }

            draft.push(pos);

            if(draft.length>=3) {
                $('mapSubtitle').textContent= `${draft.length} border points · click the first point to close the shape`;
                toast('Click the first point to finish, or keep tracing');
            }

            render();
            return;
        }

        if(mode=== 'city') {
            let country=cityPlacement?.countryId?state.countries.find(c=>c.id===cityPlacement.countryId):state.countries.find(c=>inside(pos,c.points));

            if(!country)country=state.countries.find(c=>inside(pos,c.points));

            if(country&&inside(pos,country.points)) {
                promptCity(country.id,pos);
            } else toast('Click inside a country to place a city');

            return;
        }

        if(mode=== 'select'&&!e.target.closest('.country-shape')&&!e.target.closest('.city-pin')) {
            selectedCountry=null;
            selectedCity=null;
            hoverCountry=null;
            $('countryHoverLabel')?.remove();
            $('selectionStatus').textContent= 'No country selected';
            closeInspector();
            render();
        }
    });

    function inside(p,poly) {
        let hit=false;

        for(let i=0,j=poly.length-1;i<poly.length;j=i++) {
            const a=poly[i],b=poly[j];

            if(((a.y>p.y)!==(b.y>p.y))&&(p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x))hit=!hit;
        }

        return hit;
    }

    $('overlay').addEventListener('mousemove',e=> {
        const r=$('overlay').getBoundingClientRect();
        $('coordStatus').textContent= `${Math.round((e.clientX-r.left)/r.width*100)}% / ${Math.round((e.clientY-r.top)/r.height*100)}%`;
    });

    $('overlay').addEventListener('mouseleave',()=> {
        hoverCountry=null;
        $('countryHoverLabel')?.remove();
    });

    $('clearSelectionBtn').onclick=()=> {
        draft=[];
        selectedCountry=null;
        selectedCity=null;
        hoverCountry=null;
        $('countryHoverLabel')?.remove();
        closeInspector();
        $('selectionStatus').textContent= 'No country selected';
        render();
    }
    ;

    // Drag anywhere on the map to pan the workspace. A drag suppresses the click that
    // browsers normally emit afterward, so it won't accidentally select/draw/place.
    let mapDrag=null,suppressMapClick=false;

    $('mapFrame').addEventListener('pointerdown',e=> {
        if(!state.image||e.button!==0)return;

        const stage=$('stage');

        mapDrag= {
            startX:e.clientX,startY:e.clientY,panX,panY,moved:false
        }
        ;
    });

    window.addEventListener('pointermove',e=> {
        if(!mapDrag)return;

        const dx=e.clientX-mapDrag.startX,dy=e.clientY-mapDrag.startY;

        if(!mapDrag.moved&&Math.hypot(dx,dy)>4) {
            mapDrag.moved=true;
            $('mapFrame').style.cursor= 'grabbing';
        }

        if(mapDrag.moved) {
            panX=mapDrag.panX+dx;
            panY=mapDrag.panY+dy;
            applyMapSize();
            e.preventDefault();
        }
    }
    , {
        passive:false
    });

    window.addEventListener('pointerup',()=> {
        if(!mapDrag)return;

        if(mapDrag.moved) {
            suppressMapClick=true;
            setTimeout(()=> {
                suppressMapClick=false;
            }
            ,0);
        }

        mapDrag=null;
        $('mapFrame').style.cursor= 'grab';
    });

    $('overlay').addEventListener('click',e=> {
        if(suppressMapClick) {
            e.preventDefault();
            e.stopImmediatePropagation();
        }
    }
    ,true);

    function centerCountryInVisibleMap(country) {
        if(!country||!country.points?.length||!state.image)return;

        const stage=$('stage'),frame=$('mapFrame'),panel=$('inspector');

        if(panel.classList.contains('hidden'))return;

        const xs=country.points.map(p=>p.x),ys=country.points.map(p=>p.y);
        const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
        const cx=(minX+maxX)/2,cy=(minY+maxY)/2;

        const sr=stage.getBoundingClientRect(),pr=panel.getBoundingClientRect();

        // The visible map is the part of the stage to the left of the inspector.
        const visibleRight=Math.max(sr.left,Math.min(sr.right,pr.left));
        const visibleW=Math.max(120,visibleRight-sr.left);

        const availableW=Math.max(80,visibleW-56),
        availableH=Math.max(80,stage.clientHeight-56);

        const countryW=Math.max(1,(maxX-minX)/100*fitWidth);
        const countryH=Math.max(1,(maxY-minY)/100*fitHeight);

        zoomFactor=Math.max(.35,Math.min(5,Math.min(availableW/countryW,availableH/countryH)));

        panX=0;
        panY=0;

        applyMapSize();

        // Measure the unpanned frame in viewport pixels; this avoids assumptions about
        // flex auto-margins, stage scroll offsets, and the map's original top position.
        frame.style.transform= 'none';

        const base=frame.getBoundingClientRect();

        const targetX=sr.left+visibleW/2;
        const targetY=sr.top+stage.clientHeight/2;

        const countryCenterX=base.left+(cx/100)*base.width;
        const countryCenterY=base.top+(cy/100)*base.height;

        panX=targetX-countryCenterX;

        console.log("targety: " + targetY + ", countrycentery: " + countryCenterY);

        panY=targetY-countryCenterY;

        applyMapSize();

        console.log("availables: " + availableW + ", " + availableH);
        console.log("country: " + countryW + ", " + countryH);
        console.log("panx: " + panX);
        console.log("pany: " + panY); //------------
        console.log("zoomfactor: " + zoomFactor);
    }

    function fitMap() {
        if(!state.image||!state.imageWidth||!state.imageHeight)return;

        const stage=$('stage'),frame=$('mapFrame');

        const availableW=Math.max(100,stage.clientWidth-48),availableH=Math.max(100,stage.clientHeight-48);
        const ratio=state.imageWidth/state.imageHeight;

        fitWidth=Math.min(availableW,availableH*ratio);
        fitHeight=fitWidth/ratio;

        if(fitHeight>availableH) {
            fitHeight=availableH;
            fitWidth=fitHeight*ratio;
        }

        zoomFactor=1;
        panX=0;
        panY=0;

        applyMapSize();

        stage.scrollLeft=0;
        stage.scrollTop=0;
    }

    function applyMapSize() {
        const frame=$('mapFrame');

        if(!state.image)return;

        frame.style.width= `${Math.max(1,fitWidth*zoomFactor)}px`;
        frame.style.height= `${Math.max(1,fitHeight*zoomFactor)}px`;
        frame.style.transform= `translate(${panX}px, ${panY}px)`;
    }

    $('fitBtn').onclick=()=> {
        if(!state.image)return;

        fitMap();
        toast('Map fitted to workspace');
    }
    ;

    $('mapFrame').addEventListener('wheel',e=> {
        if(!state.image)return;

        e.preventDefault();

        const stage=$('stage'),r=stage.getBoundingClientRect(),localX=e.clientX-r.left,localY=e.clientY-r.top,old=zoomFactor;

        zoomFactor=Math.max(.35,Math.min(5,zoomFactor*(e.deltaY<0?1.15:1/1.15)));

        const ratio=zoomFactor/old;

        applyMapSize();

        stage.scrollLeft=(stage.scrollLeft+localX)*ratio-localX;
        stage.scrollTop=(stage.scrollTop+localY)*ratio-localY;

        render();
    }
    , {
        passive:false
    });

    window.addEventListener('resize',()=> {
        if(state.image)fitMap();
    });

    $('exportBtn').onclick=()=> {
        const blob=new Blob([JSON.stringify(state,null,2)], {
            type: 'application/json'
        }
        ),url=URL.createObjectURL(blob),a=document.createElement('a');

        a.href=url;
        a.download=(state.title|| 'atlas').replace(/[^\w-]+/g, '-')+ '.atlas.json';
        a.click();

        URL.revokeObjectURL(url);
    };

    $('openProjectBtn').onclick=()=>$('projectFile').click();

    function loadProject(s, sourceLabel) {
        state=s;
        selectedCountry=null;
        selectedCity=null;

        closeInspector();

        if(state.image) {
            setImage(state.image,state.imageName||sourceLabel);
            $('mapTitle').textContent=state.title|| 'Untitled world';
        }

        renderLists();
        render();
        scheduleSave();
        toast(`Project loaded from ${sourceLabel}`);
    }

    $('projectFile').onchange=e=> {
        const f=e.target.files[0];

        if(!f)return;

        const reader=new FileReader();

        reader.onload=()=> {
            try {
                const s=JSON.parse(reader.result);

                if(!s||!Array.isArray(s.countries)||!Array.isArray(s.cities))throw Error();

                loadProject(s, 'Imported map');
                ProjectOpen = true;
            } catch(err) {
                toast('That project file could not be opened');
            }
        };

        reader.readAsText(f);
        e.target.value= '';
    }
    ;

    $('mapFrame').addEventListener('contextmenu',e=> {
        if(mode=== 'country'&&draft.length>=3) {
            e.preventDefault();
            promptCountry(draft.slice());
        }
    });

    window.addEventListener('keydown',e=> {
        if(e.key=== 'Escape') {
            closeModal();
            closeInspector();
            draft=[];
            editingCountryBorders=null;
            cityPlacement=null;
            render();
        }

        if(e.key=== 'Enter'&&mode=== 'country'&&draft.length>=3)promptCountry(draft.slice());
    });

    const old=localStorage.getItem('atlas-worldbuilding-project');

    if(old) {
        try {
            const s=JSON.parse(old);

            if(s&&Array.isArray(s.countries)&&Array.isArray(s.cities))loadProject(s, 'Map');
        } catch(e) {
        }
    }
})();