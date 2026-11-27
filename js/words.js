// Word lists. Lowercase a–z only (the game ignores other characters).
// Add words by typing them into the right list, separated by spaces or new lines.
const { WORDS, BOSS } = (() => {
const list = s => s.trim().split(/\s+/);

const WORDS = {
  en: {
    short: list(`
      sun cat run map sky box key fox jam red cup ink owl bee art fan fog hat ice joy kid lip mud nap oak pen ray toy van web zip arc bus dew elf gem hub ivy jet kit log
      moon star leaf rain wave fish bird tree snow wind fire gold blue mint pink rock sand salt milk cake rice soup corn bell drum song kite boat ship road path door lamp desk book page word code byte chip zoom glow`),
    mid: list(`
      pixel cloud river storm light dream ocean piano tiger orbit flame quiet brave grape lemon magic night plant quest robot sugar train vivid water youth zebra amber brush chalk dance eagle frost glide honey index juice karma lunar mango noble
      spark ember coral pearl maple cedar comet melon olive peach berry candy cocoa toast bread forest meadow canyon island valley breeze planet rocket violet silver golden castle dragon wizard knight garden butter cookie`),
    long: list(`
      keyboard galaxy thunder journey diamond blanket lantern rainbow pyramid quantum shuttle volcano whisper captain dolphin element fantasy gravity horizon kingdom library monster network phantom scatter tornado universe velocity wireframe prototype gradient interface component
      adventure butterfly chocolate dinosaur fireworks hurricane landscape lightning marathon mountain notebook paradise skeleton spaceship starlight sunflower telescope treasure waterfall wonderland`)
  },
  tl: {
    short: list(`
      ako ka sya tayo ulo mata ilog araw puso ibon isda bato tubig apoy usok init gabi baso bola dagat kain laro tulog suka asin bigas
      anak ama ina lolo lola kuya ate sapa ulap baka aso pusa manok buko saba pako tala pula puti itim`),
    mid: list(`
      bahay buwan bituin kanin sabaw ulan hangin bulaklak kalye pinto silya mesa lapis aklat guro bata kotse ilaw tindahan palengke kusina bundok bintana
      umaga hapon gulay prutas mangga saging gatas pansit lugaw lumpia adobo halaya bangka kanta sayaw tula ngiti tawa`),
    long: list(`
      kaibigan paaralan simbahan magandang masarap kalabaw paruparo halimaw hapunan almusal tanghalian bahaghari kalawakan kaharian paglalakbay kompyuter telepono
      sinigang bibingka kalabasa sapatos tsinelas eskwelahan katawan kalikasan karagatan pagkain kasiyahan pagsusulit kuwaderno`)
  }
};

// Boss words drop every 5 levels: long, slow, worth triple points.
const BOSS = {
  en: list("extraordinary constellation thunderstorm kaleidoscope unbelievable hippopotamus encyclopedia imagination"),
  tl: list("pakikipagkapwa mapagkakatiwalaan pagmamahalan kapaligiran pinakamagaling nakakatuwa pagkakaisa kinabukasan")
};

return { WORDS, BOSS };
})();
