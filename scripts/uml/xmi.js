// Ekspor model ke XMI 2.1 dialek Enterprise Architect (Sparx):
// bagian uml:Model (isi model) + xmi:Extension (tata letak diagram, warna, jenis elemen EA).
const crypto = require('crypto');
const { cx, cy } = require('./layout');

const G = k => { const h = crypto.createHash('md5').update('kopdes-ea2:' + k).digest('hex').toUpperCase(); return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)]; };
const ID = k => 'EAID_' + G(k).join('_');
const PK = k => 'EAPK_' + G(k).join('_');
const GUID = k => '{' + G(k).join('-') + '}';
const x = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\r?\n/g, '&#xA;');
const EA_SEQ = { first: 135, step: 35 }; // aturan jarak pesan EA 12 (diukur langsung dari EA)
const FILL = 13434879, WHITE = 16777215, CREAM = 15925247, LINE = 139; // warna EA = BGR

function build(groups) {
  const els = [], cons = [], dias = [], prim = new Map();
  const done = new Set();          // elemen yang sudah ditulis ke model
  const conKey = new Map();        // kunci relasi -> id
  const conEnds = [];              // {id,a,b}
  let seqno = 0;
  const now = '2026-11-25 00:00:00';

  const el = (id, type, name, pkg, o = {}) => els.push(
    `<element xmi:idref="${id}" xmi:type="uml:${type}" name="${x(name)}" scope="public"><model package="${pkg}"${o.owner ? ` owner="${o.owner}"` : ''} tpos="0" ea_eleType="element"/>` +
    `<properties${o.doc ? ` documentation="${x(o.doc)}"` : ''} isSpecification="false" sType="${o.s || type}" nType="${o.n || 0}" scope="public"${o.st ? ` stereotype="${x(o.st)}"` : ''}/>` +
    `<project author="" version="1.0" phase="1.0" created="${now}" modified="${now}" complexity="1" status="Proposed"/>` +
    `<style appearance="BackColor=${o.back === undefined ? FILL : o.back};BorderColor=${LINE};BorderWidth=-1;FontColor=-1;VSwimLanes=1;HSwimLanes=1;BorderStyle=0;"/>${o.xrefs ? `<xrefs value="${x(o.xrefs)}"/>` : ''}${o.extra || ''}</element>`);
  const pkgEl = (id, name, parent) => els.push(`<element xmi:idref="${id}" xmi:type="uml:Package" name="${x(name)}" scope="public"><model package2="${id.replace('EAPK', 'EAID')}" package="${parent}" tpos="0" ea_eleType="package"/><properties isSpecification="false" sType="Package" nType="0" scope="public"/></element>`);
  const con = (id, a, b, ta, tb, type, o = {}) => {
    const end = (tag, ref, t, e = {}) => `<${tag} xmi:idref="${ref}"><model type="${t}"/><role visibility="Public"/><type${e.m ? ` multiplicity="${e.m}"` : ''} aggregation="${e.agg || 'none'}" containment="Unspecified"/></${tag}>`;
    cons.push(`<connector xmi:idref="${id}"${o.name ? ` name="${x(o.name)}"` : ''}>${end('source', a, ta, o.src)}${end('target', b, tb, o.dst)}` +
      `<properties ea_type="${type}"${o.sub ? ` subtype="${o.sub}"` : ''}${o.st ? ` stereotype="${o.st}"` : ''} direction="${o.dir || 'Source -&gt; Destination'}"/>` +
      `<appearance linemode="${o.mode || 3}" linecolor="${LINE}" linewidth="0" seqno="${o.seq || 0}" headStyle="0" lineStyle="0"/>` +
      `<labels${o.src && o.src.m ? ` lb="${o.src.m}"` : ''}${o.dst && o.dst.m ? ` rb="${o.dst.m}"` : ''}${o.label ? ` mt="${x(o.label)}"` : ''}/>` +
      `<extendedProperties virtualInheritance="0"${o.ext || ''}/></connector>`);
  };
  const rect = n => `Left=${Math.round(n.x)};Top=${Math.round(n.y)};Right=${Math.round(n.x + n.w)};Bottom=${Math.round(n.y + n.h)};`;
  function linkGeo(e, A, B) {
    const p = e.pts, f = p[0], l = p[p.length - 1];
    const on = (q, n) => (Math.abs(q[1] - n.y) < 3 ? 1 : Math.abs(q[0] - (n.x + n.w)) < 3 ? 2 : Math.abs(q[1] - (n.y + n.h)) < 26 && q[1] >= n.y + n.h - 3 ? 3 : 4);
    const path = p.slice(1, -1).map(q => `${Math.round(q[0])}:${-Math.round(q[1])}$`).join('');
    return `SX=0;SY=0;EX=0;EY=0;EDGE=${on(f, A)};$LLB=;LLT=;LMT=;LMB=;LRT=;LRB=;IRHS=;ILHS=;Path=${path};`;
  }
  // items: [{id,n,back}], links: [{id,e,A,B}]
  function dia(s, type, pkg, items, links, sub, lanes) {
    const inDia = new Set(items.map(i => i.id)), shown = new Set(links.map(l => l.id));
    const hidden = conEnds.filter(c => inDia.has(c.a) && inDia.has(c.b) && !shown.has(c.id));
    let k = items.length + 1;
    const body = items.map(i => `<element geometry="${rect(i.n)}" subject="${i.id}" seqno="${--k}" style="DUID=${G(s.key + i.id)[0]};BCol=${i.back === undefined ? FILL : i.back};LCol=${LINE};LWth=1;"/>`).reverse().join('') +
      links.map(l => `<element geometry="${linkGeo(l.e, l.A, l.B)}" subject="${l.id}" style="Mode=3;EOID=${G(s.key + l.to)[0]};SOID=${G(s.key + l.from)[0]};Color=${LINE};LWidth=0;Hidden=0;"/>`).join('') +
      hidden.map(c => `<element geometry="SX=0;SY=0;EX=0;EY=0;EDGE=2;$LLB=;LLT=;LMT=;LMB=;LRT=;LRB=;IRHS=;ILHS=;Path=;" subject="${c.id}" style="Mode=3;Hidden=1;"/>`).join('') +
      (lanes || []).map((l, i) => `<element geometry="width=${l.w};" subject="${ID('lane:' + s.key + i)}" style="swimlane;name=${x(l.name)};class=;partition=${i + 1};description=;"/>`).join('');
    const sw = (lanes || []).map((l, i) => `SW${i + 1}=${l.w};`).join('');
    dias.push(`<diagram xmi:id="${ID('dia:' + s.key)}"><model package="${pkg}" localID="${++seqno}" owner="${pkg}"/><properties name="${x(s.title)}" documentation="${x(s.caption)}" type="${type}"${sub ? ` stereotype="${sub}"` : ''}/>` +
      `<project author="" version="1.0" created="${now}" modified="${now}"/><style1 value="ShowPrivate=1;ShowProtected=1;ShowPublic=1;HideRelationships=0;Locked=0;Border=1;HighlightForeign=0;PackageContents=0;SequenceNotes=0;ScalePrintImage=0;PPgs.cx=1;PPgs.cy=1;DocSize.cx=${s.w};DocSize.cy=${s.h};ShowDetails=0;Orientation=P;Zoom=100;ShowTags=0;OpParams=1;VisibleAttributeDetail=0;ShowOpRetType=1;ShowIcons=1;CollabNums=0;HideProps=0;ShowReqs=0;ShowCons=0;PaperSize=9;HideParents=0;UseAlias=0;HideAtts=0;HideOps=0;HideStereo=0;HideElemStereo=0;ShowTests=0;ShowMaint=0;"/>` +
      `<style2 value="ExcludeRTF=0;DocAll=0;HideQuals=0;AttPkg=1;ShowTests=0;ShowMaint=0;SuppressFOC=1;MatrixActive=0;SwimlanesActive=1;MatrixLineWidth=1;MatrixLocked=0;TConnectorNotation=UML 2.1;TExplicitNavigability=0;ShowNotes=0;SuppressBrackets=${type === 'Sequence' ? 1 : 0};"/>` +
      `<swimlanes value="locked=false;orientation=0;width=0;inbar=false;names=false;color=-1;bold=false;fcol=0;tcol=-1;ofCol=-1;ufCol=-1;hl=1;cls=0;${sw}"/><matrixitems value="locked=false;matrixactive=false;swimlanesactive=true;kanbanactive=false;width=1;clrLine=0;"/><extendedProperties/><elements>${body}</elements></diagram>`);
  }
  const typeId = t => { const k = 'EAnone_' + t.replace(/[^A-Za-z0-9]/g, '_'); prim.set(k, t); return k; };
  const pkgXml = (id, name, parent, inner) => { pkgEl(id, name, parent); return `<packagedElement xmi:type="uml:Package" xmi:id="${id}" name="${x(name)}" visibility="public">${inner}</packagedElement>\n`; };
  const assocXml = (id, a, b, o = {}) => {
    const mult = (pre, m) => { if (!m) return ''; const [lo, hi] = m.includes('..') ? m.split('..') : [m, m]; return `<lowerValue xmi:type="uml:LiteralInteger" xmi:id="${pre}_lo" value="${lo}"/><upperValue xmi:type="uml:LiteralUnlimitedNatural" xmi:id="${pre}_up" value="${hi === '*' ? '-1' : hi}"/>`; };
    const D = id.replace('EAID_', 'EAID_dst'), S = id.replace('EAID_', 'EAID_src');
    return `<packagedElement xmi:type="uml:Association" xmi:id="${id}"${o.name ? ` name="${x(o.name)}"` : ''} visibility="public"><memberEnd xmi:idref="${D}"/><ownedEnd xmi:type="uml:Property" xmi:id="${D}" visibility="public" association="${id}" isStatic="false" isReadOnly="false" isDerived="false" isOrdered="false" isUnique="true" isDerivedUnion="false" aggregation="none"><type xmi:idref="${b}"/>${mult(D, o.mb)}</ownedEnd><memberEnd xmi:idref="${S}"/><ownedEnd xmi:type="uml:Property" xmi:id="${S}" visibility="public" association="${id}" isStatic="false" isReadOnly="false" isDerived="false" isOrdered="false" isUnique="true" isDerivedUnion="false" aggregation="${o.comp ? 'composite' : 'none'}"><type xmi:idref="${a}"/>${mult(S, o.ma)}</ownedEnd></packagedElement>`;
  };
  const ROOT = PK('root');
  let model = '';

  // ============================================================== USE CASE
  {
    const P = PK('uc'), PA = PK('uc-aktor'), PU = PK('uc-usecase');
    const actors = new Map(), ucs = new Map();
    const diaPk = new Map();
    let assoc = '';
    const inner = new Map(); // id -> include/extend/generalization
    const addInner = (id, s) => inner.set(id, (inner.get(id) || '') + s);
    const later = [];
    for (const s of groups.useCase) {
      const map = {}, items = [], links = [];
      for (const n of s.nodes) {
        if (n.t === 'boundary') { const id = ID('bnd:' + s.key); el(id, 'Boundary', n.text, P, { back: WHITE }); items.push({ id, n, back: WHITE }); continue; }
        const id = n.t === 'actor' ? ID('actor:' + n.text) : ID('uc:' + n.text);
        map[n.id] = { id, n };
        if (n.t === 'actor') { if (!actors.has(id)) actors.set(id, n); } else { const o = ucs.get(id); if (!o || (!o.doc && n.doc)) ucs.set(id, n); }
        items.push({ id, n });
      }
      for (const e of s.edges) {
        const A = map[e.from], B = map[e.to], k = `${e.type}:${A.id}:${B.id}`;
        let id = conKey.get(k);
        if (!id) {
          id = ID('con:' + k); conKey.set(k, id); conEnds.push({ id, a: A.id, b: B.id });
          const ta = A.n.t === 'actor' ? 'Actor' : 'UseCase', tb = B.n.t === 'actor' ? 'Actor' : 'UseCase';
          if (e.type === 'assoc') { assoc += assocXml(id, A.id, B.id); con(id, A.id, B.id, ta, tb, 'UseCase', { sub: '', dir: 'Unspecified' }); }
          if (e.type === 'gen') { addInner(A.id, `<generalization xmi:type="uml:Generalization" xmi:id="${id}" general="${B.id}"/>`); con(id, A.id, B.id, ta, tb, 'Generalization'); }
          if (e.type === 'include') { addInner(A.id, `<include xmi:type="uml:Include" xmi:id="${id}" visibility="public" addition="${B.id}"/>`); con(id, A.id, B.id, ta, tb, 'UseCase', { sub: 'Includes', st: 'include', label: '«include»' }); }
          if (e.type === 'extend') { addInner(A.id, `<extend xmi:type="uml:Extend" xmi:id="${id}" visibility="public" extendedCase="${B.id}" extension="${A.id}"/>`); con(id, A.id, B.id, ta, tb, 'UseCase', { sub: 'Extends', st: 'extend', label: '«extend»' }); }
        }
        links.push({ id, e, A: A.n, B: B.n, from: A.id, to: B.id });
      }
      later.push(() => dia(s, 'Use Case', P, items, links));
    }
    let xa = '', xu = '';
    actors.forEach((n, id) => { xa += `<packagedElement xmi:type="uml:Actor" xmi:id="${id}" name="${x(n.text)}" visibility="public">${inner.get(id) || ''}</packagedElement>`; el(id, 'Actor', n.text, PA, { doc: n.doc, st: n.text === 'Midtrans' ? 'system' : '' }); });
    ucs.forEach((n, id) => { xu += `<packagedElement xmi:type="uml:UseCase" xmi:id="${id}" name="${x(n.text)}" visibility="public">${inner.get(id) || ''}</packagedElement>`; el(id, 'UseCase', n.text, PU, { doc: n.doc }); });
    later.forEach(f => f()); void diaPk; void done;
    model += pkgXml(P, '1. Use Case', ROOT, pkgXml(PA, 'Aktor', P, xa) + pkgXml(PU, 'Use Case', P, xu) + assoc);
  }

  // ================================================================= CLASS
  {
    const P = PK('cls'); let all = '';
    for (const s of groups.kelas) {
      const p = PK('cls:' + s.key); let inX = ''; const map = {}, items = [], links = [], gens = {}, sub = {};
      const modul = s.nodes.some(n => n.t === 'package');
      s.nodes.filter(n => n.t === 'package').forEach(n => { const id = PK(s.key + n.id); map[n.id] = { id, pid: id, n, t: 'Package' }; sub[n.text.replace('src/', '')] = { id, n, xml: '' }; items.push({ id, n, back: CREAM }); });
      for (const e of s.edges) if (e.type === 'gen') (gens[e.from] = gens[e.from] || []).push(e);
      const body = {};
      for (const n of s.nodes) {
        if (n.t === 'note') { const id = ID(s.key + n.id); inX += `<ownedComment xmi:type="uml:Comment" xmi:id="${id}" body="${x(n.text)}"/>`; el(id, 'Note', '', p, { doc: n.text, back: WHITE }); items.push({ id, n, back: WHITE }); continue; }
        if (n.t !== 'class') continue;
        const id = ID(s.key + n.id), en = n.stereo === 'enumeration', own = modul ? sub[n.pkg].id : p;
        map[n.id] = { id, n, t: en ? 'Enumeration' : 'Class' }; items.push({ id, n });
        let xAttr = '', extA = '', extO = '', xOps = '';
        (n.attrs || []).forEach((a, i) => {
          const aid = ID(`${s.key}${n.id}:a${i}`);
          if (en) { xAttr += `<ownedLiteral xmi:type="uml:EnumerationLiteral" xmi:id="${aid}" name="${x(a)}"/>`; extA += `<attribute xmi:idref="${aid}" name="${x(a)}" scope="Public"><properties collection="false" duplicates="0"/><stereotype stereotype="enum"/></attribute>`; return; }
          const m = a.match(/^([*\s+-]*)((?:PK |FK )*)([^:]+?)(?::\s*(.+))?$/), nn = a.startsWith('*'), keys = (m[2] || '').trim().split(' ').filter(Boolean);
          const vis = a.startsWith('- ') ? 'private' : 'public', ty = m[4];
          xAttr += `<ownedAttribute xmi:type="uml:Property" xmi:id="${aid}" name="${x(m[3].trim())}" visibility="${vis}" isStatic="false" isReadOnly="false" isDerived="false" isOrdered="false" isUnique="true" isDerivedUnion="false">${ty ? `<type xmi:idref="${typeId(ty)}"/>` : ''}</ownedAttribute>`;
          extA += `<attribute xmi:idref="${aid}" name="${x(m[3].trim())}" scope="${vis === 'private' ? 'Private' : 'Public'}"><model ea_localid="0"/><properties${ty ? ` type="${x(ty)}"` : ''} derived="0" collection="${keys.includes('PK') ? 'false' : 'false'}" duplicates="${nn ? 1 : 0}" changeability="changeable"/>${keys.length ? `<stereotype stereotype="${keys.join(',')}"/>` : ''}</attribute>`;
        });
        (n.ops || []).forEach((o, i) => {
          const oid = ID(`${s.key}${n.id}:o${i}`), st = (o.match(/«(.+?)»/) || [])[1], nm = o.replace(/^[+-]\s*/, '').replace(/«.+?»\s*/, '').replace(/\(.*\)$/, '');
          xOps += `<ownedOperation xmi:id="${oid}" name="${x(nm)}" visibility="${o.startsWith('-') ? 'private' : 'public'}" concurrency="sequential"/>`;
          extO += `<operation xmi:idref="${oid}" name="${x(nm)}" scope="Public"><properties position="${i}"/>${st ? `<stereotype stereotype="${x(st)}"/>` : ''}</operation>`;
        });
        body[n.id] = { own, xml: `<packagedElement xmi:type="uml:${en ? 'Enumeration' : 'Class'}" xmi:id="${id}" name="${x(n.name)}" visibility="public">${xAttr}${xOps}@@G@@</packagedElement>` };
        el(id, en ? 'Enumeration' : 'Class', n.name, own, { st: en ? '' : n.stereo, extra: `<attributes>${extA}</attributes><operations>${extO}</operations>` });
      }
      let rel = '';
      for (const e of s.edges) {
        const A = map[e.from], B = map[e.to], id = ID(`${s.key}:${e.id}`);
        conEnds.push({ id, a: A.id, b: B.id });
        if (e.type === 'gen') { e.xml = `<generalization xmi:type="uml:Generalization" xmi:id="${id}" general="${B.id}"/>`; con(id, A.id, B.id, 'Class', 'Class', 'Generalization'); }
        else if (e.type === 'dep') { rel += `<packagedElement xmi:type="uml:Dependency" xmi:id="${id}" visibility="public" supplier="${B.pid || B.id}" client="${A.pid || A.id}"/>`; con(id, A.id, B.id, A.t, B.t, 'Dependency', { st: e.label && e.label.startsWith('«use»') ? 'use' : '', label: e.label }); }
        else {
          rel += assocXml(id, A.id, B.id, { name: e.fk || e.label, ma: e.ma, mb: e.mb, comp: e.type === 'comp' });
          con(id, A.id, B.id, 'Class', 'Class', e.type === 'comp' ? 'Aggregation' : 'Association', { sub: e.type === 'comp' ? 'Strong' : '', name: e.fk || e.label, dir: 'Unspecified', src: { m: e.ma }, dst: { m: e.mb, agg: e.type === 'comp' ? 'composite' : 'none' }, label: e.label, st: e.fk ? 'FK' : '' });
        }
        links.push({ id, e, A: A.n, B: B.n, from: A.id, to: B.id });
      }
      for (const k of Object.keys(body)) {
        const xml = body[k].xml.replace('@@G@@', (gens[k] || []).map(e => e.xml).join(''));
        const sp = Object.values(sub).find(q => q.id === body[k].own);
        if (sp) sp.xml += xml; else inX += xml;
      }
      Object.entries(sub).forEach(([name, q]) => { inX += pkgXml(q.id, name, p, q.xml); });
      dia(s, 'Logical', p, items, links);
      all += pkgXml(p, s.title, P, inX + rel);
    }
    model += pkgXml(P, '2. Class Diagram', ROOT, all);
  }

  // ============================================================== ACTIVITY
  {
    const P = PK('act'); let all = '';
    const T = { action: ['Action', 'Action', 0], decision: ['DecisionNode', 'Decision', 0], merge: ['MergeNode', 'MergeNode', 0], initial: ['InitialNode', 'StateNode', 100], final: ['ActivityFinalNode', 'StateNode', 101] };
    for (const s of groups.activity) {
      const p = PK(s.key), act = ID('act:' + s.key), items = [], links = []; let nd = '', ed = '', gr = '';
      const lanes = s.nodes.filter(n => n.t === 'lane');
      el(act, 'Activity', s.title, p, { doc: s.caption });
      lanes.forEach(l => {
        const id = ID(s.key + l.id), kids = s.nodes.filter(n => n.parent === l.id);
        gr += `<group xmi:type="uml:ActivityPartition" xmi:id="${id}" name="${x(l.text)}" visibility="public">${kids.map(k => `<node xmi:idref="${ID(s.key + k.id)}"/>`).join('')}</group>`;
        el(id, 'ActivityPartition', l.text, p, { owner: act, back: WHITE });
      });
      s.nodes.filter(n => T[n.t]).forEach(n => {
        const id = ID(s.key + n.id), [u, st, nt] = T[n.t], name = n.t === 'initial' ? 'Mulai' : n.t === 'final' ? 'Selesai' : n.text;
        nd += `<node xmi:type="uml:${u}" xmi:id="${id}" name="${x(name)}" visibility="public" inPartition="${ID(s.key + n.parent)}"/>`;
        el(id, st, name, p, { owner: ID(s.key + n.parent), s: st, n: nt }); items.push({ id, n });
      });
      s.edges.forEach(e => {
        const id = ID(`${s.key}:${e.id}`), a = s.get(e.from), b = s.get(e.to), ia = ID(s.key + a.id), ib = ID(s.key + b.id);
        ed += `<edge xmi:type="uml:ControlFlow" xmi:id="${id}" visibility="public" source="${ia}" target="${ib}">${e.guard ? `<guard xmi:type="uml:OpaqueExpression" xmi:id="${id}_g" body="${x(e.guard)}"/>` : ''}</edge>`;
        con(id, ia, ib, T[a.t][1], T[b.t][1], 'ControlFlow', { label: e.label, ext: e.guard ? ` privatedata2="${x(e.guard)}"` : '' });
        links.push({ id, e, A: a, B: b, from: ia, to: ib });
      });
      dia(s, 'Activity', p, items, links, null, lanes.map((l, i) => ({ name: l.text, w: Math.round(i === 0 ? l.x + l.w : l.w) })));
      all += pkgXml(p, `ACT ${s.key.slice(4, 6)} ${s.title}`, P, `<packagedElement xmi:type="uml:Activity" xmi:id="${act}" name="${x(s.title)}" visibility="public">${nd}${ed}${gr}</packagedElement>`);
    }
    model += pkgXml(P, '3. Activity Diagram', ROOT, all);
  }

  // ============================================================== SEQUENCE
  {
    const P = PK('sd'); let all = '';
    const FT = { alt: 0, opt: 1, break: 2, loop: 4 };
    for (const s of groups.sequence) {
      const p = PK(s.key), items = [], links = [];
      const lls = s.nodes.filter(n => n.t === 'lifeline'), frs = s.nodes.filter(n => n.t === 'frag');
      let attr = '', ll = '', msg = '';
      frs.forEach(f => {
        const id = ID(s.key + f.id);
        const bounds = [0, ...f.elses.map(e => e.dy), f.h], names = [f.guard, ...f.elses.map(e => e.guard)];
        // EA menyimpan operand dari bawah ke atas
        const parts = names.map((nm, i) => `@PAR;Name=${nm || ''};Size=${Math.round(bounds[i + 1] - bounds[i])};GUID=${GUID(s.key + f.id + i)};@ENDPAR;`).reverse().join('');
        el(id, 'InteractionFragment', '', p, { n: FT[f.text], back: WHITE, xrefs: `$XREFPROP=$XID=${GUID(s.key + f.id + 'x')}$XID;$NAM=Partitions$NAM;$TYP=element property$TYP;$VIS=Public$VIS;$PAR=0$PAR;$DES=${parts}$DES;$CLT=${GUID(s.key + f.id)}$CLT;$SUP=&lt;none&gt;$SUP;$ENDXREF;`.replace('&lt;none&gt;', '<none>') });
        items.push({ id, n: f, back: WHITE });
      });
      const LL = pid => (s.get(pid).kind === 'actor' ? ID('ll:' + s.key + pid) : ID(s.key + pid));
      let aktor = '';
      lls.forEach(n => {
        const id = ID(s.key + n.id), lid = LL(n.id);
        attr += `<ownedAttribute xmi:type="uml:Property" xmi:id="${id}_p" name="${x(n.text)}"/>`;
        ll += `<lifeline xmi:type="uml:Lifeline" xmi:id="${lid}" name="${x(n.text)}" visibility="public" represents="${id}_p"/>`;
        if (n.kind === 'actor') { aktor += `<packagedElement xmi:type="uml:Actor" xmi:id="${id}" name="${x(n.text)}" visibility="public"/>`; el(id, 'Actor', n.text, p); }
        else el(id, 'Sequence', n.text, p, { st: n.kind });
        items.push({ id, n: { ...n, y: n.y, h: n.h } });
      });
      // fragmen bersarang -> struktur UML (combinedFragment / operand)
      const evs = s.edges.map(e => ({ e, y: e.pts[0][1] }));
      const inside = (a, f) => a >= f.y && a <= f.y + f.h;
      const opIndex = (f, y) => { let k = 0; f.elses.forEach((q, i) => { if (y > f.y + q.dy) k = i + 1; }); return k; };
      function gen(list, fl) {
        const tops = fl.filter(f => !fl.some(o => o !== f && f.y > o.y && f.y + f.h < o.y + o.h));
        const parts = [...tops.map(f => ({ y: f.y, f })), ...list.filter(v => !tops.some(f => inside(v.y, f))).map(v => ({ y: v.y, v }))].sort((a, b) => a.y - b.y);
        return parts.map(q => {
          if (q.v) {
            const e = q.v.e, id = ID(`${s.key}:${e.id}`);
            return `<fragment xmi:type="uml:OccurrenceSpecification" xmi:id="${id}_fs" covered="${LL(e.pA)}"/><fragment xmi:type="uml:OccurrenceSpecification" xmi:id="${id}_fr" covered="${LL(e.pB)}"/>`;
          }
          const f = q.f, fid = ID(s.key + f.id), names = [f.guard, ...f.elses.map(z => z.guard)];
          const il = list.filter(v => inside(v.y, f)), inf = fl.filter(o => o !== f && o.y > f.y && o.y + o.h < f.y + f.h);
          return `<fragment xmi:type="uml:CombinedFragment" xmi:id="${fid}" name="" visibility="public" interactionOperator="${f.text}">` + names.map((nm, k) => `<operand xmi:type="uml:InteractionOperand" xmi:id="${fid}_o${k}" visibility="public"><guard xmi:type="uml:InteractionConstraint" xmi:id="${fid}_g${k}"><specification xmi:type="uml:OpaqueExpression" xmi:id="${fid}_s${k}" body="${x(nm || '')}"/></guard>${gen(il.filter(v => opIndex(f, v.y) === k), inf.filter(o => opIndex(f, o.y) === k))}</operand>`).join('') + '</fragment>';
        }).join('');
      }
      const frag = gen(evs, frs);
      let prevY = null;
      s.edges.forEach(e => {
        const id = ID(`${s.key}:${e.id}`), ia = ID(s.key + e.pA), ib = ID(s.key + e.pB), a = e.pts[0], b = e.pts[e.pts.length - 1];
        const ty = Math.round(a[1]), expect = prevY === null ? EA_SEQ.first : prevY + EA_SEQ.step, extra = ty - expect;
        if (extra < 0) throw new Error(`${s.key}: pesan ${e.num} terlalu rapat untuk EA (${extra})`);
        prevY = ty;
        msg += `<message xmi:type="uml:Message" xmi:id="${id}" name="${x(e.text)}" visibility="public" messageKind="complete" messageSort="${e.type === 'reply' ? 'reply' : 'synchCall'}" sendEvent="${id}_fs" receiveEvent="${id}_fr"/>`;
        con(id, ia, ib, s.get(e.pA).kind === 'actor' ? 'Actor' : 'Sequence', s.get(e.pB).kind === 'actor' ? 'Actor' : 'Sequence', 'Sequence', { name: e.text, mode: 1, seq: e.num, label: e.text, ext: ` privatedata1="Synchronous" privatedata2="retval=void;" privatedata3="Call" privatedata4="${e.type === 'reply' ? 1 : 0}" privatedata5="SX=0;SY=${-extra};EX=0;EY=${-extra};" sequence_points="PtStartX=${Math.round(a[0])};PtStartY=${-Math.round(a[1])};PtEndX=${Math.round(b[0])};PtEndY=${-Math.round(b[1])};" diagram="${ID('dia:' + s.key)}"` });
        links.push({ id, e: { pts: [a, b] }, A: s.get(e.pA), B: s.get(e.pB), from: ia, to: ib });
      });
      dia(s, 'Sequence', p, items, links);
      all += pkgXml(p, `SD ${s.key.slice(3, 5)} ${s.title}`, P, `${aktor}<packagedElement xmi:type="uml:Collaboration" xmi:id="${ID('col:' + s.key)}" name="EA_Collaboration${s.key.slice(3, 5)}" visibility="public">${attr}<ownedBehavior xmi:type="uml:Interaction" xmi:id="${ID('int:' + s.key)}" name="EA_Interaction${s.key.slice(3, 5)}" visibility="public">${ll}${frag}${msg}</ownedBehavior></packagedElement>`);
    }
    model += pkgXml(P, '4. Sequence Diagram', ROOT, all);
  }

  // ========================================================= STATE MACHINE
  {
    const P = PK('stm'); let all = '';
    const T = { state: ['State', 'State', 0], initial: ['Pseudostate', 'StateNode', 3], final: ['FinalState', 'StateNode', 4], choice: ['Pseudostate', 'StateNode', 11] };
    for (const s of groups.state) {
      const p = PK(s.key), items = [], links = []; let v = '', tr = '';
      s.nodes.forEach(n => {
        const id = ID(s.key + n.id), [u, st, nt] = T[n.t], nm = n.text || { initial: 'Mulai', final: 'Selesai', choice: '' }[n.t];
        v += `<subvertex xmi:type="uml:${u}" xmi:id="${id}" name="${x(nm)}" visibility="public"${n.t === 'initial' ? ' kind="initial"' : n.t === 'choice' ? ' kind="choice"' : ''}/>`;
        el(id, st, nm, p, { s: st, n: nt, doc: (n.inner || []).join('\n') }); items.push({ id, n });
      });
      s.edges.forEach(e => {
        const id = ID(`${s.key}:${e.id}`), a = s.get(e.from), b = s.get(e.to), ia = ID(s.key + a.id), ib = ID(s.key + b.id);
        const g = (e.label.match(/\[(.+?)\]/) || [])[1] || '', tg = e.label.replace(/\s*\[.+?\]\s*/g, ' ').trim();
        tr += `<transition xmi:type="uml:Transition" xmi:id="${id}" visibility="public" kind="external" source="${ia}" target="${ib}"${tg ? ` name="${x(tg)}"` : ''}>${g ? `<guard xmi:type="uml:Constraint" xmi:id="${id}_g"><specification xmi:type="uml:OpaqueExpression" xmi:id="${id}_gs" body="${x(g)}"/></guard>` : ''}</transition>`;
        con(id, ia, ib, T[a.t][1], T[b.t][1], 'StateFlow', { label: e.label, ext: `${tg ? ` privatedata1="${x(tg)}"` : ''}${g ? ` privatedata2="${x(g)}"` : ''}` });
        links.push({ id, e, A: a, B: b, from: ia, to: ib });
      });
      dia(s, 'Statechart', p, items, links);
      all += pkgXml(p, s.title, P, `<packagedElement xmi:type="uml:StateMachine" xmi:id="${ID('sm:' + s.key)}" name="${x(s.title)}" visibility="public"><region xmi:type="uml:Region" xmi:id="${ID('rg:' + s.key)}" name="Region" visibility="public">${v}${tr}</region></packagedElement>`);
    }
    model += pkgXml(P, '5. State Machine', ROOT, all);
  }

  // ======================================== PACKAGE, COMPONENT, DEPLOYMENT
  {
    const P = PK('lain'); let all = '';
    const T = { component: ['Component', 'Component'], device: ['Device', 'Device'], artifact: ['Artifact', 'Artifact'] };
    for (const s of groups.lain) {
      const p = PK(s.key), items = [], links = [], map = {}; let inX = '';
      s.nodes.forEach(n => {
        if (n.t === 'package') { const id = PK(s.key + n.id), eid = id; map[n.id] = { id: eid, pid: id, n, t: 'Package' }; inX += pkgXml(id, n.text, p, ''); items.push({ id: eid, n, back: CREAM }); return; }
        const id = ID(s.key + n.id), exec = n.stereo === 'executionEnvironment', [u, st] = exec ? ['ExecutionEnvironment', 'ExecutionEnvironment'] : T[n.t];
        map[n.id] = { id, n, t: st };
        inX += `<packagedElement xmi:type="uml:${u}" xmi:id="${id}" name="${x(n.text)}" visibility="public"/>`;
        el(id, st, n.text, p, { st: ['component', 'device', 'artifact', 'executionEnvironment'].includes(n.stereo) ? '' : n.stereo, doc: (n.sub || []).join('\n'), back: n.t === 'device' ? CREAM : FILL });
        items.push({ id, n, back: n.t === 'device' ? CREAM : FILL });
      });
      items.sort((a, b) => (b.n.w * b.n.h) - (a.n.w * a.n.h));
      s.edges.forEach(e => {
        const A = map[e.from], B = map[e.to], id = ID(`${s.key}:${e.id}`);
        if (e.type === 'dep') { inX += `<packagedElement xmi:type="uml:Dependency" xmi:id="${id}" name="${x(e.label)}" visibility="public" supplier="${B.pid || B.id}" client="${A.pid || A.id}"/>`; con(id, A.id, B.id, A.t, B.t, 'Dependency', { name: e.label, label: e.label }); }
        else { inX += assocXml(id, A.id, B.id, { name: e.label }); con(id, A.id, B.id, A.t, B.t, 'Association', { name: e.label, label: e.label, dir: 'Unspecified' }); }
        links.push({ id, e, A: A.n, B: B.n, from: A.id, to: B.id });
      });
      dia(s, { pkg: 'Package', cmp: 'Component', dep: 'Deployment' }[s.kind], p, items, links);
      all += pkgXml(p, s.title, P, inX);
    }
    model += pkgXml(P, '6. Package, Component & Deployment', ROOT, all);
  }

  const prims = [...prim].map(([id, n]) => `<packagedElement xmi:type="uml:PrimitiveType" xmi:id="${id}" name="${x(n)}" visibility="public"/>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<xmi:XMI xmi:version="2.1" xmlns:uml="http://schema.omg.org/spec/UML/2.1" xmlns:xmi="http://schema.omg.org/spec/XMI/2.1">\n<xmi:Documentation exporter="Enterprise Architect" exporterVersion="6.5"/>\n` +
    `<uml:Model xmi:type="uml:Model" name="EA_Model" visibility="public">\n<packagedElement xmi:type="uml:Package" xmi:id="${ROOT}" name="Kopdes Merah Putih" visibility="public">\n${model}</packagedElement>\n</uml:Model>\n` +
    `<xmi:Extension extender="Enterprise Architect" extenderID="6.5">\n<elements>\n<element xmi:idref="${ROOT}" xmi:type="uml:Package" name="Kopdes Merah Putih" scope="public"><model package2="${ROOT.replace('EAPK', 'EAID')}" tpos="0" ea_eleType="package"/><properties isSpecification="false" sType="Package" nType="0" scope="public"/></element>\n${els.join('\n')}\n</elements>\n<connectors>\n${cons.join('\n')}\n</connectors>\n` +
    `<primitivetypes><packagedElement xmi:type="uml:Package" xmi:id="EAPrimitiveTypesPackage" name="EA_PrimitiveTypes_Package" visibility="public"><packagedElement xmi:type="uml:Package" xmi:id="EAnoneTypesPackage" name="EA_none_Types_Package" visibility="public">${prims}</packagedElement></packagedElement></primitivetypes>\n<profiles/>\n<diagrams>\n${dias.join('\n')}\n</diagrams>\n</xmi:Extension>\n</xmi:XMI>\n`;
}
module.exports = { build };
