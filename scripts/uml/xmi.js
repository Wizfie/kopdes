// Ekspor model ke XMI 2.1 (format yang dibaca Enterprise Architect:
// Publish/Import → Import Model from XMI). Elemen, relasi, dan tata letak
// diagram (posisi elemen) diambil dari layout yang sama dengan gambar.
const crypto = require('crypto');
const lib = require('./lib');

const guid = key => {
  const h = crypto.createHash('md5').update('kopdes-uml:' + key).digest('hex').toUpperCase();
  return `${h.slice(0, 8)}_${h.slice(8, 12)}_${h.slice(12, 16)}_${h.slice(16, 20)}_${h.slice(20, 32)}`;
};
const ID = k => 'EAID_' + guid(k);
const PK = k => 'EAPK_' + guid(k);
const x = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\n/g, '&#xA;');
const geo = (l, t, r, b) => `Left=${Math.round(l)};Top=${Math.round(t)};Right=${Math.round(r)};Bottom=${Math.round(b)};`;

function build({ useCases, classDiagrams, sequences, activities, tables, fks }) {
  const pk = [];          // XML paket
  const extElements = []; // <element> di xmi:Extension
  const diagrams = [];    // <diagram> di xmi:Extension
  const types = new Map();
  const typeRef = t => { if (!types.has(t)) types.set(t, ID('type:' + t)); return types.get(t); };
  const elemExt = (id, type, name, stereo, doc, pkgId) => extElements.push(
    `<element xmi:idref="${id}" xmi:type="${type}" name="${x(name)}" scope="public"><model package="${pkgId}"/><properties documentation="${x(doc || '')}" isSpecification="false" sType="${type.replace('uml:', '')}" nType="0" scope="public"${stereo ? ` stereotype="${x(stereo)}"` : ''}/></element>`);
  let seq = 0;
  const diag = (key, name, type, pkgId, items, links) => {
    diagrams.push(`<diagram xmi:id="${ID('diag:' + key)}"><model package="${pkgId}" owner="${pkgId}"/><properties name="${x(name)}" type="${type}"/><elements>` +
      items.map((it, i) => `<element geometry="${it.g}" subject="${it.id}" seqno="${i + 1}" style="DUID=${guid(key + it.id).slice(0, 8)};"/>`).join('') +
      (links || []).map(id => `<element geometry="SX=0;SY=0;EX=0;EY=0;" subject="${id}" style="Hidden=0;"/>`).join('') +
      `</elements></diagram>`);
  };

  // ---------------------------------------------------------- USE CASE
  const ucPkg = PK('pkg:usecase');
  const actorPkg = PK('pkg:aktor');
  const actorCanon = { a_admin_k: 'a_admin' };
  const actors = new Map();
  let ucXml = '';
  for (const d of useCases) {
    const L = lib.layoutUseCase(d);
    const p = PK('pkg:' + d.key);
    let inner = '';
    const items = [];
    const linkIds = [];
    const incl = {}; const ext = {};
    for (const l of L.links) {
      if (l.type === 'include') (incl[l.a] = incl[l.a] || []).push(l);
      if (l.type === 'extend') (ext[l.a] = ext[l.a] || []).push(l);
    }
    for (const n of Object.values(L.nodes)) {
      const canon = actorCanon[n.id] || n.id;
      if (n.kind === 'actor') {
        if (!actors.has(canon)) actors.set(canon, { name: n.name, doc: n.doc, stereo: n.stereo, gens: [] });
        items.push({ id: ID(canon), g: geo(n.x - 20, n.y - 10, n.x + 20, n.y + 70) });
      } else {
        const id = ID(n.id);
        const kids = (incl[n.id] || []).map(l => `<include xmi:type="uml:Include" xmi:id="${ID('inc:' + l.a + l.b)}" addition="${ID(l.b)}"/>`).join('') +
          (ext[n.id] || []).map(l => `<extend xmi:type="uml:Extend" xmi:id="${ID('ext:' + l.a + l.b)}" extendedCase="${ID(l.b)}"/>`).join('');
        inner += `<packagedElement xmi:type="uml:UseCase" xmi:id="${id}" name="${x(n.name)}" visibility="public">${kids}</packagedElement>`;
        elemExt(id, 'uml:UseCase', n.name, null, n.doc, p);
        items.push({ id, g: geo(n.x - n.rx, n.y - n.ry, n.x + n.rx, n.y + n.ry) });
      }
    }
    for (const l of L.links) {
      if (l.type === 'include') linkIds.push(ID('inc:' + l.a + l.b));
      else if (l.type === 'extend') linkIds.push(ID('ext:' + l.a + l.b));
      else if (l.type === 'gen') { actors.get(actorCanon[l.a] || l.a).gens.push(ID(actorCanon[l.b] || l.b)); linkIds.push(ID('gen:' + (actorCanon[l.a] || l.a))); }
      else {
        const aid = ID(actorCanon[l.a] || l.a), uid = ID(l.b), asId = ID('assoc:' + d.key + l.a + l.b);
        inner += `<packagedElement xmi:type="uml:Association" xmi:id="${asId}" visibility="public">` +
          `<memberEnd xmi:idref="${asId}_s"/><memberEnd xmi:idref="${asId}_t"/>` +
          `<ownedEnd xmi:type="uml:Property" xmi:id="${asId}_s" association="${asId}" aggregation="none"><type xmi:idref="${aid}"/></ownedEnd>` +
          `<ownedEnd xmi:type="uml:Property" xmi:id="${asId}_t" association="${asId}" aggregation="none"><type xmi:idref="${uid}"/></ownedEnd></packagedElement>`;
        linkIds.push(asId);
      }
    }
    ucXml += `<packagedElement xmi:type="uml:Package" xmi:id="${p}" name="UC ${x(d.title)}" visibility="public">${inner}</packagedElement>`;
    diag(d.key, 'Use Case ' + d.title, 'Use Case', p, items, linkIds);
  }
  let actorXml = '';
  for (const [k, a] of actors) {
    actorXml += `<packagedElement xmi:type="uml:Actor" xmi:id="${ID(k)}" name="${x(a.name)}" visibility="public">` +
      a.gens.map(g => `<generalization xmi:type="uml:Generalization" xmi:id="${ID('gen:' + k)}" general="${g}"/>`).join('') + `</packagedElement>`;
    elemExt(ID(k), 'uml:Actor', a.name, a.stereo, a.doc, actorPkg);
  }
  pk.push(`<packagedElement xmi:type="uml:Package" xmi:id="${ucPkg}" name="1. Use Case" visibility="public">` +
    `<packagedElement xmi:type="uml:Package" xmi:id="${actorPkg}" name="Aktor" visibility="public">${actorXml}</packagedElement>${ucXml}</packagedElement>`);

  // ---------------------------------------------------------- DATA MODEL
  const erdDef = classDiagrams.find(c => c.key === 'class-erd');
  const erdR = lib.renderClassDiagram(erdDef).layout;
  const dmPkg = PK('pkg:datamodel');
  let dm = '';
  const dmItems = [];
  const dmLinks = [];
  for (const [t, cols] of Object.entries(tables)) {
    const cid = ID('tbl:' + t);
    const attrs = cols.map(c => {
      const aid = ID(`col:${t}.${c.name}`);
      return `<ownedAttribute xmi:type="uml:Property" xmi:id="${aid}" name="${x(c.name)}" visibility="public" isUnique="${c.flags.includes('U') || c.flags.includes('PK')}"><type xmi:idref="${typeRef(c.type)}"/><lowerValue xmi:type="uml:LiteralInteger" xmi:id="${aid}_lo" value="${c.flags.includes('NN') || c.flags.includes('PK') ? 1 : 0}"/><upperValue xmi:type="uml:LiteralInteger" xmi:id="${aid}_up" value="1"/></ownedAttribute>`;
    }).join('');
    dm += `<packagedElement xmi:type="uml:Class" xmi:id="${cid}" name="${t}" visibility="public">${attrs}</packagedElement>`;
    elemExt(cid, 'uml:Class', t, 'table', `Tabel MySQL ${t}`, dmPkg);
    const b = erdR.boxes[t];
    dmItems.push({ id: cid, g: geo(b.x, b.y, b.x + b.w, b.y + b.h) });
  }
  for (const f of fks) {
    const asId = ID(`fk:${f.t}.${f.c}`);
    const lower = f.nn ? 1 : 0;
    const many = f.t === 'order_items' && f.c === 'order_id' ? 1 : 0;
    dm += `<packagedElement xmi:type="uml:Association" xmi:id="${asId}" name="FK_${f.t}_${f.c}" visibility="public">` +
      `<memberEnd xmi:idref="${asId}_src"/><memberEnd xmi:idref="${asId}_dst"/>` +
      `<ownedEnd xmi:type="uml:Property" xmi:id="${asId}_src" name="${f.c}" association="${asId}" aggregation="none"><type xmi:idref="${ID('tbl:' + f.t)}"/><lowerValue xmi:type="uml:LiteralInteger" xmi:id="${asId}_sl" value="${many}"/><upperValue xmi:type="uml:LiteralUnlimitedNatural" xmi:id="${asId}_su" value="-1"/></ownedEnd>` +
      `<ownedEnd xmi:type="uml:Property" xmi:id="${asId}_dst" name="id" association="${asId}" aggregation="none"><type xmi:idref="${ID('tbl:' + f.rt)}"/><lowerValue xmi:type="uml:LiteralInteger" xmi:id="${asId}_dl" value="${lower}"/><upperValue xmi:type="uml:LiteralInteger" xmi:id="${asId}_du" value="1"/></ownedEnd>` +
      `</packagedElement>`;
    dmLinks.push(asId);
  }
  // catatan ERD
  erdDef.notes.forEach((n, i) => {
    const nid = ID('note:erd:' + i);
    dm += `<ownedComment xmi:type="uml:Comment" xmi:id="${nid}" body="${x(n.lines.join('\n'))}"/>`;
    dmItems.push({ id: nid, g: geo(n.x, n.y, n.x + (n.w || 300), n.y + (n.h || 100)) });
  });
  let typeXml = '';
  for (const [t, id] of types) typeXml += `<packagedElement xmi:type="uml:PrimitiveType" xmi:id="${id}" name="${x(t)}" visibility="public"/>`;
  diag('class-erd', erdDef.title, 'Logical', dmPkg, dmItems, dmLinks);

  // ---------------------------------------------------------- ARSITEKTUR
  const archDef = classDiagrams.find(c => c.key === 'class-arsitektur');
  const archR = lib.renderClassDiagram(archDef).layout;
  const arPkg = PK('pkg:arsitektur');
  let ar = '';
  const arItems = [];
  const arLinks = [];
  for (const p of archDef.packages) {
    let members = '';
    for (const id of p.members) {
      const c = archDef.classes.find(q => q.id === id);
      const cid = ID('mod:' + id);
      members += `<packagedElement xmi:type="uml:Class" xmi:id="${cid}" name="${x(c.name)}" visibility="public">` +
        (c.attrs || []).map((a, i) => `<ownedAttribute xmi:type="uml:Property" xmi:id="${cid}_a${i}" name="${x(a.replace(/^[+-]/, ''))}" visibility="public"/>`).join('') +
        (c.ops || []).map((o, i) => `<ownedOperation xmi:id="${cid}_o${i}" name="${x(o.replace(/^[+-]/, '').replace(/\(.*\)$/, ''))}" visibility="${o.startsWith('-') ? 'private' : 'public'}"/>`).join('') +
        `</packagedElement>`;
      elemExt(cid, 'uml:Class', c.name, c.stereo, `src/${p.name}/${c.name}.js`, PK('pkg:mod:' + p.id));
      const b = archR.boxes[id];
      arItems.push({ id: cid, g: geo(b.x, b.y, b.x + b.w, b.y + b.h) });
    }
    ar += `<packagedElement xmi:type="uml:Package" xmi:id="${PK('pkg:mod:' + p.id)}" name="${p.name}" visibility="public">${members}</packagedElement>`;
  }
  for (const id of ['x_db', 'x_mid']) {
    const c = archDef.classes.find(q => q.id === id);
    const cid = ID('mod:' + id);
    ar += `<packagedElement xmi:type="uml:Class" xmi:id="${cid}" name="${x(c.name)}" visibility="public"/>`;
    elemExt(cid, 'uml:Class', c.name, c.stereo, (c.attrs || []).join('\n'), arPkg);
    const b = archR.boxes[id];
    arItems.push({ id: cid, g: geo(b.x, b.y, b.x + b.w, b.y + b.h) });
  }
  const depEnd = id => id.startsWith('p_') ? PK('pkg:mod:' + id) : ID('mod:' + id);
  archDef.links.forEach((l, i) => {
    const did = ID('dep:' + i);
    ar += `<packagedElement xmi:type="uml:Dependency" xmi:id="${did}" name="${x((l.label || '').replace(/[«»]/g, ''))}" visibility="public" client="${depEnd(l.a)}" supplier="${depEnd(l.b)}"/>`;
    arLinks.push(did);
  });
  diag('class-arsitektur', archDef.title, 'Logical', arPkg, arItems, arLinks);
  pk.push(`<packagedElement xmi:type="uml:Package" xmi:id="${PK('pkg:class')}" name="2. Class Diagram" visibility="public">` +
    `<packagedElement xmi:type="uml:Package" xmi:id="${dmPkg}" name="Model Data (ERD)" visibility="public">${dm}</packagedElement>` +
    `<packagedElement xmi:type="uml:Package" xmi:id="${PK('pkg:types')}" name="Tipe Data MySQL" visibility="public">${typeXml}</packagedElement>` +
    `<packagedElement xmi:type="uml:Package" xmi:id="${arPkg}" name="Arsitektur Modul" visibility="public">${ar}</packagedElement></packagedElement>`);

  // ---------------------------------------------------------- SEQUENCE
  let sqXml = '';
  for (const d of sequences) {
    const p = PK('pkg:' + d.key);
    const inter = ID('int:' + d.key);
    let lifelines = '', frags = '', msgs = '', attrs = '';
    for (const part of d.parts) {
      const lid = ID(`ll:${d.key}:${part.id}`);
      attrs += `<ownedAttribute xmi:type="uml:Property" xmi:id="${lid}_p" name="${x(part.name)}"/>`;
      lifelines += `<lifeline xmi:type="uml:Lifeline" xmi:id="${lid}" name="${x(part.name)}" represents="${lid}_p"/>`;
    }
    let n = 0;
    for (const s of d.steps) {
      const m = s.m || s.r || (s.self ? [s.self[0], s.self[0], s.self[1]] : null);
      if (!m) continue;
      n++;
      const mid = ID(`msg:${d.key}:${n}`);
      const sendE = `${mid}_s`, recvE = `${mid}_r`;
      frags += `<fragment xmi:type="uml:MessageOccurrenceSpecification" xmi:id="${sendE}" covered="${ID(`ll:${d.key}:${m[0]}`)}" message="${mid}"/>` +
        `<fragment xmi:type="uml:MessageOccurrenceSpecification" xmi:id="${recvE}" covered="${ID(`ll:${d.key}:${m[1]}`)}" message="${mid}"/>`;
      msgs += `<message xmi:type="uml:Message" xmi:id="${mid}" name="${x(m[2])}" messageKind="complete" messageSort="${s.r ? 'reply' : 'synchCall'}" sendEvent="${sendE}" receiveEvent="${recvE}"/>`;
    }
    sqXml += `<packagedElement xmi:type="uml:Package" xmi:id="${p}" name="SD ${x(d.title)}" visibility="public">` +
      `<packagedElement xmi:type="uml:Collaboration" xmi:id="${ID('col:' + d.key)}" name="${x(d.title)}">${attrs}` +
      `<ownedBehavior xmi:type="uml:Interaction" xmi:id="${inter}" name="${x(d.title)}">${lifelines}${frags}${msgs}</ownedBehavior></packagedElement></packagedElement>`;
  }
  pk.push(`<packagedElement xmi:type="uml:Package" xmi:id="${PK('pkg:seq')}" name="3. Sequence Diagram" visibility="public">${sqXml}</packagedElement>`);

  // ---------------------------------------------------------- ACTIVITY
  let acXml = '';
  for (const d of activities) {
    const r = lib.renderActivity(d).layout;
    const p = PK('pkg:' + d.key);
    const act = ID('act:' + d.key);
    let nodes = '', edges = '', groups = '';
    const items = [];
    const linkIds = [];
    const typeOf = { start: 'uml:InitialNode', end: 'uml:ActivityFinalNode', flowend: 'uml:FlowFinalNode', dec: 'uml:DecisionNode', merge: 'uml:MergeNode', act: 'uml:OpaqueAction', fork: 'uml:ForkNode' };
    for (const l of d.lanes) {
      const gid = ID(`lane:${d.key}:${l.id}`);
      const nodeIds = d.nodes.filter(nn => nn.lane === l.id && nn.t !== 'note').map(nn => ID(`node:${d.key}:${nn.id}`));
      groups += `<group xmi:type="uml:ActivityPartition" xmi:id="${gid}" name="${x(l.name)}" node="${nodeIds.join(' ')}"/>`;
      const L = r.laneX[l.id];
      items.push({ id: gid, g: geo(L.x, 44, L.x + L.w, r.H - 30) });
    }
    for (const nn of Object.values(r.N)) {
      const nid = ID(`node:${d.key}:${nn.id}`);
      if (nn.t === 'note') {
        nodes += ''; // catatan sebagai komentar paket
        items.push({ id: nid, g: geo(nn.x - nn.w / 2, nn.y - nn.h / 2, nn.x + nn.w / 2, nn.y + nn.h / 2) });
        continue;
      }
      const name = nn.text || (nn.t === 'start' ? 'Mulai' : nn.t === 'end' ? 'Selesai' : '');
      nodes += `<node xmi:type="${typeOf[nn.t]}" xmi:id="${nid}" name="${x(name)}" inPartition="${ID(`lane:${d.key}:${nn.lane}`)}"/>`;
      items.push({ id: nid, g: geo(nn.x - nn.w / 2, nn.y - nn.h / 2, nn.x + nn.w / 2, nn.y + nn.h / 2) });
    }
    d.edges.forEach((e, i) => {
      const eid = ID(`edge:${d.key}:${i}`);
      edges += `<edge xmi:type="uml:ControlFlow" xmi:id="${eid}" source="${ID(`node:${d.key}:${e.from}`)}" target="${ID(`node:${d.key}:${e.to}`)}"${e.label ? ` name=""` : ''}>` +
        (e.label ? `<guard xmi:type="uml:LiteralString" xmi:id="${eid}_g" value="${x(e.label)}"/>` : '') + `</edge>`;
      linkIds.push(eid);
    });
    const comments = d.nodes.filter(nn => nn.t === 'note').map(nn => `<ownedComment xmi:type="uml:Comment" xmi:id="${ID(`node:${d.key}:${nn.id}`)}" body="${x(nn.text)}"/>`).join('');
    acXml += `<packagedElement xmi:type="uml:Package" xmi:id="${p}" name="ACT ${x(d.title)}" visibility="public">${comments}` +
      `<packagedElement xmi:type="uml:Activity" xmi:id="${act}" name="${x(d.title)}" visibility="public">${groups}${nodes}${edges}</packagedElement></packagedElement>`;
    diag(d.key, 'Activity ' + d.title, 'Activity', p, items, linkIds);
  }
  pk.push(`<packagedElement xmi:type="uml:Package" xmi:id="${PK('pkg:act')}" name="4. Activity Diagram" visibility="public">${acXml}</packagedElement>`);

  return `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<xmi:XMI xmi:version="2.1" xmlns:uml="http://schema.omg.org/spec/UML/2.1" xmlns:xmi="http://schema.omg.org/spec/XMI/2.1">\n` +
    `<xmi:Documentation exporter="Enterprise Architect" exporterVersion="6.5"/>\n` +
    `<uml:Model xmi:type="uml:Model" name="EA_Model" visibility="public">` +
    `<packagedElement xmi:type="uml:Package" xmi:id="${PK('pkg:root')}" name="Kopdes Merah Putih POS" visibility="public">${pk.join('\n')}</packagedElement>` +
    `</uml:Model>\n<xmi:Extension extender="Enterprise Architect" extenderID="6.5"><elements>${extElements.join('')}</elements><diagrams>${diagrams.join('\n')}</diagrams></xmi:Extension>\n</xmi:XMI>\n`;
}

module.exports = { build };
