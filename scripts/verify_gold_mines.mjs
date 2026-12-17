// Run with node scripts/verify_gold_mines.mjs. Vite resolves the app's extensionless TS imports.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  appType: 'custom',
});
const load = (path) => server.ssrLoadModule('/src/' + path);
try {
  const { GOLD_MINES: mines, MINE_STATUSES, matchesMineStatusFilter, isFlagshipMine,
    weightedMineAisc, getCostTier, hasCostSample } = await load('data/goldMines.ts');
  const { CHINA_LISTED_MINES: cn } = await load('data/minesChina.ts');
  const { CHINA_COMPANY_PROFILES: profiles } = await load('data/companiesChina.ts');
  const { GLOBAL_COMPANY_PROFILES: globalProfiles } = await load('data/companiesGlobal.ts');
  const { GLOBAL_LISTED_MINES: global } = await load('data/minesGlobal.ts');
  const { buildCompanyAggregates } = await load('data/companyProfiles.ts');
  const { getEnrichedMineSpecs } = await load('utils/mineEnrichment.ts');
  const { computeDynamicCostCurve } = await load('utils/valuationEngine.ts');
  const { MineDossier } = await load('components/MineDossier.tsx');
  const { SensitivityModule } = await load('components/SensitivityModule.tsx');
  const ids = new Set();
  const locations = new Set();
  for (const m of mines) {
    assert(!ids.has(m.id), 'Duplicate ' + m.id);
    ids.add(m.id);
    const [x, y] = m.coordinates;
    assert(m.coordinates.length === 2 && Number.isFinite(x) && Math.abs(x) <= 180
      && Number.isFinite(y) && Math.abs(y) <= 90, m.id);
    assert(!locations.has(m.coordinates.join(',')), 'Repeated coordinates ' + m.id);
    locations.add(m.coordinates.join(','));
    assert(MINE_STATUSES.includes(m.status), m.id);
    for (const k of ['outputTonnes', 'outputKoz', 'aiscUsdPerOz', 'reservesTonnes', 'resourcesTonnes', 'gradeGt', 'estimatedLomYears']) {
      if (k === 'resourcesTonnes' && m[k] === undefined) continue;
      assert(m[k] === null || (Number.isFinite(m[k]) && m[k] >= 0), m.id + ' ' + k);
    }
    for (const component of [MineDossier, SensitivityModule]) {
      const html = renderToStaticMarkup(createElement(component, { mine: m, allMines: mines }));
      assert.doesNotMatch(html, /NaN|Infinity|\$null|\$undefined|\$0(?:\.0+)?(?:\b|<)/,
        component.name + ' ' + m.id);
    }
  }
  let references = 0;
  for (const file of ['src/data/supplyDisruptions.ts', 'src/components/GoldMiningAlphaPanels.tsx']) {
    const src = await readFile(file, 'utf8');
    const refs = [...src.matchAll(/\bmineId:\s*['"]([^'"]+)['"]/g)];
    assert(refs.length > 0, file);
    for (const [, id] of refs) assert(ids.has(id), 'Orphan ' + id);
    references += refs.length;
  }

  const groups = ['GROUP_OPERATING','GROUP_DEVELOPMENT','GROUP_EXPLORATION','GROUP_INACTIVE'];
  assert.equal(new Set(cn.map(m => m.status)).size, 8);
  for (const m of cn) {
    assert.equal(typeof m.isFlagship, 'boolean', m.id);
    assert.equal(groups.filter(g => matchesMineStatusFilter(m.status, g)).length, 1);
    assert(matchesMineStatusFilter(m.status, m.status) && matchesMineStatusFilter(m.status, 'ALL'));
    if (!matchesMineStatusFilter(m.status, 'GROUP_OPERATING') || m.groupOnly) assert.equal(m.outputTonnes, null, m.id);
    if (m.outputTonnes === null) {
      assert.equal(m.outputKoz, null, m.id);
      assert.equal(m.aiscUsdPerOz, null, m.id);
      assert.deepEqual(m.history, [], m.id);
    } else {
      assert(Math.abs(m.outputTonnes * 1000 / 31.1034768 - m.outputKoz) < .001, m.id);
    }
    const specs = getEnrichedMineSpecs(m);
    if (m.resourcesTonnes != null) assert.equal(specs.estimatedResourcesTonnes, m.resourcesTonnes);
    else if (m.reservesTonnes === null) assert.equal(specs.estimatedResourcesTonnes, null);
    if (m.reservesTonnes === null) assert.equal(specs.reserveToResourcePct, null);
  }
  assert.equal(profiles.length, 20);
  assert.deepEqual(new Set(cn.map(m => m.companyGroup)), new Set(profiles.map(p => p.companyGroup)));
  // Regression checks for individual assets. A count alone cannot detect a missing split.
  const requiredSplits = {
    紫金矿业: ['zeravshan-tajikistan', 'taror-zijin', 'norton-paddington', 'binduli-zijin', 'zijinshan-zijin'],
    山东黄金: ['sanshandao', 'xiling-sdgold', 'jiaojia-sdgold', 'sizhuang-sdgold'],
    中金黄金: ['shaling-zhongjin', 'paishanlou-zhongjin', 'wulaga-zhongjin'],
    招金矿业: ['haiyu-gold', 'canzhuang-zhaojin', 'zaozigou-ex-zhaojin'],
    赤峰黄金: ['jilong-chifeng', 'zhuanshanzi-chifeng', 'sepon-laos', 'sepon-west'],
    山金国际: ['dachaidan-shanjin', 'qinglonggou-shanjin', 'xijinggou-shanjin', 'twinhills-shanjin'],
    灵宝黄金: ['lingbao-nanshan', 'qiangma-lingbao', 'jinchan-lingbao'],
    湖南黄金: ['hunan-woxi', 'dawan-hunan', 'yidinan-hunan', 'xiakan-hunan'],
    恒邦股份: ['hengbang-liaoshang', 'lazigou-hengbang', 'dongdaokou-hengbang', 'fuludi-hengbang'],
    中国黄金国际: ['jiama-cgg', 'csh-cgg', 'csh-deep-cgg'],
    西部黄金: ['xibu-hatu', 'hatu-ii-xibu', 'xibu-axi', 'katbaasu-xibu', 'hami-xibu'],
    四川黄金: ['sichuan-suoluogou', 'suoluo-ex-sichuan', 'gaochang-sichuan'],
    '招金黄金(中润)': ['vatukoula-fiji', 'vatukoula-spl1201', 'vatukoula-spl1344'],
    晓程科技: ['akroma-xiaocheng', 'akanko-xiaocheng', 'fgm-xiaocheng'],
    万国黄金集团: ['gold-ridge-wanguo', 'xinzhuang-wanguo', 'ridge-ex-wanguo'],
    潼关黄金: ['tongguan-shaanxi', 'xiangshun-tongguan', 'tongxin-tongguan', 'beidong-tongguan'],
    集海资源: ['songjiagou-jihai', 'songjiagou-ug-jihai', 'denggezhuang-jihai'],
    玉龙股份: ['pajingo-yulong', 'pajingo-epm28460', 'pajingo-epm28492', 'pajingo-epm28493', 'pajingo-epm28491'],
    鹏欣资源: ['orkney-pengxin', ...[1,2,3,4,5,7].map(n => `orkney-${n}-pengxin`)],
    华钰矿业: ['konchoch-huayu', 'nibao-huayu', 'nibao-deep-huayu'],
  };
  const aggregates = buildCompanyAggregates();
  for (const p of profiles) {
    const a = aggregates.find(a => a.profile === p);
    const tracked = a.trackedMines.filter(m => !m.groupOnly);
    assert(tracked.some(isFlagshipMine), p.companyGroup);
    for (const id of requiredSplits[p.companyGroup]) {
      assert(tracked.some(m => m.id === id), p.companyGroup + ' missing ' + id);
    }
    assert.equal(new Set(tracked.map(m => m.nameCn)).size, tracked.length, p.companyGroup);
    assert(!tracked.some(m => /[/／]|\(含/.test(m.nameCn)), p.companyGroup);
    const baseline = p.annualReportGold.corpMinedGoldTonnes;
    assert(a.trackedEquityOutputTonnes <= baseline + 0.005, p.companyGroup);
    if (!p.annualReportGold.minedGoldNote) {
      assert(a.tracked100OutputTonnes <= baseline + 0.005, p.companyGroup);
    }
    if (!tracked.some(hasCostSample)) assert.equal(a.trackedWeightedAisc, null);
    console.log(p.companyGroup, tracked.length, 'records, FY24 full / equity / profile (t)',
      a.tracked100OutputTonnes.toFixed(3), a.trackedEquityOutputTonnes.toFixed(3), baseline,
      p.annualReportGold.minedGoldNote ? '(unverified baseline)' : '');
  }
  const ghana = cn.filter(m => m.companyGroup === '晓程科技');

  assert.equal(globalProfiles.length, 19);
  assert.equal(new Set(globalProfiles.map(p => p.companyGroup)).size, 19);
  assert.deepEqual(new Set(global.map(m => m.companyGroup)), new Set(globalProfiles.map(p => p.companyGroup)));
  assert.deepEqual(new Set(global.map(m => m.status)), new Set(MINE_STATUSES));
  const globalById = new Map(global.map(m => [m.id, m]));
  const originalGlobalIds = [
    'muruntau', 'olimpiada', 'grasberg', 'carlin', 'cortez', 'turquoise-ridge', 'kibali',
    'pueblo-viejo', 'loulo-gounkoto', 'north-mara', 'boddington', 'cadia', 'lihir', 'tanami',
    'ahafo', 'penasquito', 'merian', 'detour-lake', 'canadian-malartic', 'fosterville', 'kittila',
    'south-deep', 'tarkwa', 'salares-norte', 'geita', 'sukari', 'tropicana', 'tasiast', 'paracatu',
    'super-pit', 'hounde', 'ity-gold', 'fekola', 'fruta-del-norte', 'mponeng', 'cowal',
    'brucejack-nem', 'yanacocha-nem', 'cerro-negro-nem', 'bulyanhulu-gold', 'meadowbank-aem',
    'meliadine-aem', 'st-ives-gfi', 'gruyere-gfi', 'obuasi-au', 'fort-knox-kgc', 'yandal-nst',
    'island-gold-agi', 'cote-gold-iag', 'kisladag-ego', 'yaoure-pru',
  ];
  assert.equal(new Set(originalGlobalIds).size, 51);
  for (const id of originalGlobalIds) assert(globalById.has(id), 'Removed global ID ' + id);

  const globalSplits = {
    Newmont: ['ahafo-north', 'subika', 'red-chris', 'red-chris-block-cave', 'yanacocha-sulfides',
      'norte-abierto', 'caspiche', 'nueva-union', 'galore-creek', 'conga', 'telfer', 'eleonore',
      'musselwhite', 'porcupine', 'cc-v'],
    'Barrick Gold': ['phoenix', 'kibali', 'goldrush', 'fourmile', 'reko-diq', 'donlin-gold',
      'pascua-lama', 'long-canyon', 'pierina', 'tongon', 'hemlo'],
    'Agnico Eagle': ['laronde', 'laronde-zone-5', 'macassa', 'goldex', 'akasaba-west', 'pinos-altos',
      'la-india', 'creston-mascota', 'hope-bay', 'upper-beaver', 'san-nicolas', 'wasamac',
      'hammond-reef', 'santa-gertrudis', 'amaruq', 'odyssey'],
    'NMMC (国有)': ['daugyztau', 'amantaytau', 'kokpatas', 'zarmitan', 'gujumsay', 'marjanbulak',
      'pistali', 'bessapantau', 'karakutan'],
    Polyus: ['blagodatnoye', 'natalka', 'verninskoye', 'kuranakh', 'alluvials', 'sukhoi-log',
      'chertovo-koryto', 'chulbatkan', 'razdolinskoye', 'panimba'],
    'AngloGold Ashanti': ['iduapriem', 'siguiri', 'sunrise-dam', 'cuiaba', 'lamego', 'serra-grande',
      'cerro-vanguardia', 'arthur', 'silicon', 'merlin', 'quebradona', 'corrego-do-sitio'],
    'Gold Fields': ['agnew', 'granny-smith', 'cerro-corona', 'damang', 'windfall'],
    'Kinross Gold': ['round-mountain', 'bald-mountain', 'la-coipa', 'manh-choh', 'great-bear',
      'lobo', 'marte', 'maricunga', 'kettle-river', 'buckhorn'],
    'Freeport-McMoRan': ['grasberg-block-cave', 'dmlz', 'big-gossan', 'kucing-liar', 'grasberg-open-pit'],
    'Northern Star': ['yandal-nst', 'thunderbox', 'bronzewing', 'pogo', 'carosue-dam',
      'kanowna-belle', 'south-kalgoorlie', 'hemi'],
    'Endeavour Mining': ['sabodala-massawa', 'massawa', 'mana', 'lafigue', 'assafou', 'kalana', 'bantou'],
    'Harmony Gold': ['moab-khotsong', 'hidden-valley', 'tshepong-north', 'tshepong-south', 'joel',
      'target-1', 'doornkop', 'kusasalethu', 'kalgold', 'mws', 'wafi-golpu', 'eva-copper',
      'bambanani', 'unisel', 'masimong'],
    B2Gold: ['masbate', 'otjikoto', 'goose-back-river', 'fekola-regional', 'anaconda', 'bantako',
      'dandoko', 'gramalote', 'springbok', 'antelope'],
    'Evolution Mining': ['ernest-henry', 'red-lake', 'mungari', 'northparkes', 'mt-rawdon'],
    'Alamos Gold': ['young-davidson', 'magino', 'mulatos', 'la-yaqui-grande', 'puerto-del-aire',
      'lynn-lake', 'kirazli', 'agi-dagi', 'camyurt', 'quartz-mountain'],
    'Lundin Gold': ['fdn-south', 'bonza-sur', 'trancaloma', 'suarez-basin'],
    IAMGOLD: ['essakane', 'westwood', 'gosselin', 'nelligan', 'monster-lake', 'philibert'],
    'Eldorado Gold': ['lamaque', 'triangle', 'ormaque', 'efemcukuru', 'olympias', 'skouries',
      'perama-hill', 'certej', 'stratoni', 'mavres-petres'],
    'Perseus Mining': ['edikan', 'sissingue', 'fimbiasso', 'bagoe', 'nyanzaga', 'meyas-sand', 'cma-underground'],
  };
  for (const profile of globalProfiles) {
    const { companyGroup, annualReportGold: gold } = profile;
    const a = aggregates.find(a => a.profile === profile);
    const tracked = a.trackedMines;
    assert(tracked.some(m => m.isFlagship), companyGroup);
    assert.equal(new Set(tracked.map(m => m.nameCn)).size, tracked.length, companyGroup);
    for (const id of globalSplits[companyGroup]) {
      assert.equal(globalById.get(id)?.companyGroup, companyGroup, 'Missing or misplaced ' + id);
    }
    if (!gold.minedGoldNote) assert(a.trackedEquityOutputTonnes <= gold.corpMinedGoldTonnes + 0.005, companyGroup);
    if (!tracked.some(hasCostSample)) assert.equal(a.trackedWeightedAisc, null, companyGroup);
    console.log(companyGroup, tracked.length, 'records, FY24 full / equity / profile (t)',
      a.tracked100OutputTonnes.toFixed(3), a.trackedEquityOutputTonnes.toFixed(3),
      gold.corpMinedGoldTonnes.toFixed(3), gold.minedGoldNote ? '(scope difference)' : '');
  }
  for (const m of global) {
    assert.equal(typeof m.isFlagship, 'boolean', m.id);
    assert.equal(typeof m.licenseNote, 'string', m.id);
    assert(m.licenseNote.trim().length > 0, m.id);
    assert(!/[/／]|[（(]含/.test(m.nameCn + m.nameEn), m.id);
    assert.equal(groups.filter(group => matchesMineStatusFilter(m.status, group)).length, 1, m.id);
    if (!matchesMineStatusFilter(m.status, 'GROUP_OPERATING')) assert.equal(m.outputTonnes, null, m.id);
    if (m.outputTonnes === null) {
      assert.equal(m.outputKoz, null, m.id);
      assert.equal(m.aiscUsdPerOz, null, m.id);
      assert.deepEqual(m.history, [], m.id);
    } else {
      assert(m.outputTonnes > 0 && m.outputKoz > 0, m.id);
      assert(Math.abs(m.outputTonnes * 1000 / 31.1034768 - m.outputKoz) < .001, m.id);
      assert.deepEqual(m.history, [{ year: 2024, tonnes: m.outputTonnes }], m.id);
      assert(m.aiscUsdPerOz === null || m.aiscUsdPerOz > 0, m.id);
    }
  }
  assert.equal(globalById.get('yandal-nst').nameEn, 'Jundee');
  assert.equal(globalById.get('thunderbox').nameEn, 'Thunderbox');
  for (const [id, company] of Object.entries({
    akyem: '紫金矿业', porgera: '紫金矿业', veladero: '山东黄金', kibali: 'Barrick Gold',
    'norte-abierto': 'Newmont', 'wafi-golpu': 'Harmony Gold', gramalote: 'B2Gold',
  })) {
    assert.deepEqual(mines.filter(m => m.id === id).map(m => m.companyGroup), [company], id);
  }
  // Joint reporting and satellite ore must not create a second cost-curve sample.
  for (const id of ['subika', 'gounkoto', 'odyssey', 'amaruq', 'massawa', 'grasberg-block-cave',
    'thunderbox', 'bronzewing', 'manh-choh', 'la-yaqui-grande', 'triangle', 'cardinal-fekola']) {
    assert.equal(globalById.get(id).outputTonnes, null, id);
  }
  for (const [id, expectedKoz, expectedAisc] of [
    ['boddington', 590, 1288], ['kibali', 686.417, 1123], ['yandal-nst', 280.963, null],
    ['grasberg', 1861, null], ['cote-gold-iag', 199, 1658], ['fruta-del-norte', 502.029, 875],
  ]) {
    assert.equal(globalById.get(id).outputKoz, expectedKoz, id);
    assert.equal(globalById.get(id).aiscUsdPerOz, expectedAisc, id);
  }
  assert.equal(ghana.length, 3);
  assert.equal(ghana.filter(isFlagshipMine).length, 2);
  assert.deepEqual([null, 0, -1, NaN, Infinity, 999, 1000, 1300, 1301].map(getCostTier),
    ['unknown','unknown','unknown','unknown','unknown','low','mid','mid','high']);
  const sample = { ...ghana[0], outputTonnes: 2, equityPct: 50, aiscUsdPerOz: 1234 };
  const mixed = [sample, { ...sample, outputTonnes: null }, { ...sample, aiscUsdPerOz: null }];
  for (const basis of ['full','equity']) {
    assert.equal(weightedMineAisc(mixed, basis), 1234);
    assert.equal(weightedMineAisc(ghana, basis), null);
  }
  const shock = { energyShockPct: 0, localCurrencyDeprecPct: 0, copperPriceShockPct: 0,
    minorByProductShockPct: 0, royaltyHikePct: 0, spotGoldUsdOz: 2500 };
  assert.equal(computeDynamicCostCurve(mixed, shock).totalOutputTonnes, 2);
  assert.equal(computeDynamicCostCurve(ghana, shock).baseSorted.length, 0);
  assert.equal(computeDynamicCostCurve(mines, shock).baseSorted.length, mines.filter(hasCostSample).length);
  const globalSamples = global.filter(hasCostSample);
  const globalCurve = computeDynamicCostCurve(global, { ...shock, energyShockPct: 20,
    localCurrencyDeprecPct: 5, copperPriceShockPct: -10, royaltyHikePct: 2 });
  const expectedTonnes = globalSamples.reduce((total, m) => total + m.outputTonnes, 0);
  assert(globalSamples.length > 0 && globalSamples.length < global.length);
  assert.equal(globalCurve.totalOutputTonnes, expectedTonnes);
  for (const curve of [globalCurve.baseSorted, globalCurve.shockSorted]) {
    assert.deepEqual(new Set(curve.map(point => point.mine.id)), new Set(globalSamples.map(m => m.id)));
    assert.equal(curve.length, globalSamples.length);
    let cumulative = 0;
    let previousAisc = 0;
    for (const point of curve) {
      assert(Number.isFinite(point.aisc) && point.aisc >= previousAisc, point.mine.id);
      assert(Math.abs(point.xStart - cumulative) < 1e-8, point.mine.id);
      cumulative += point.mine.outputTonnes;
      assert(Math.abs(point.xEnd - cumulative) < 1e-8, point.mine.id);
      previousAisc = point.aisc;
    }
    assert(Math.abs(cumulative - expectedTonnes) < 1e-8);
  }
  console.log('PASS', mines.length, 'unique IDs / coordinates,', references, 'references,',
    cn.length, 'CN records,', cn.filter(m => m.groupOnly).length, 'group only,',
    cn.filter(m => m.outputTonnes !== null).length, 'with output,', cn.filter(hasCostSample).length, 'with AISC.',
    global.length, 'global records,', global.filter(m => m.outputTonnes !== null).length,
    'with output,', globalSamples.length, 'with AISC.');
} finally {
  await server.close();
}
