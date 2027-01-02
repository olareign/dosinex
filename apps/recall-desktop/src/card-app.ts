import type { Speed } from "@dosinex/recall";
import type { CardView } from "@dosinex/recall/extension";
import type { Others } from "../../recall-extension/src/live";
import type { CardPlace } from "../../recall-extension/src/store";
import type { Call, CallSummary, CvBrief, HelpBasis, Page, SavedCv } from "@dosinex/recall";
import { woven } from "./talk";
import type { Desk, Details, FromDesk, Said, ToDesk } from "./desk";
import { LOGO } from "./logo";
import type { CardBridge } from "./overlay";

/*
 * The desktop app's cue card, the only thing Recall shows on the screen. Before a call it is ready, with Start. During a
 * call it shows what Recall answered and never what was said. Panels open below the card, outside it, so they never
 * cover an answer. Action buttons are icons; their names show when pointed at and are read out.
 */
(() => {
  const NO_DETAILS: Details = {
    name: "",
    cvId: null,
    noCv: false,
    summary: "",
    field: "",
    role: "",
    company: "",
    job: "",
    topics: [],
    more: "",
  };
  const { send: post, tall, on } = (window as unknown as { recallCardApp: CardBridge }).recallCardApp;
  const send = (m: FromDesk) => post(m);

  const LIGHT =
    "--bg:#fff;--bgrgb:255 255 255;--ink:#111118;--onink:#fff;--sub:#45475a;--line:#dedee6;--line2:#ececf1;--soft:#f1f1f5;--hover:#f4f4f7;--field:#f7f7f9;--muted:#2f3142;--faint:#6b6d7e;--strong:#000;--say:#2b2c3b;--ok:#157a45;--oksoft:#e3f6ea;--okline:#9fd8b5;--logo:#21128e;--lost:#b3261e;--iamb:#ad5700;--iblue:#1d5fd0;--iteal:#0b7a75;--barline:#d6ccff;--askbg:#1d1836;--askline:#1d1836;--used:#c9cad6;--bad:#c0241b;--acc:#5a31f4;--tint:#efebfe;--onacc:#fff;--warn:#8a4a00;--glow:0 18px 48px rgb(20 20 40 / 18%)";
  const DARK =
    "--bg:#26272d;--bgrgb:38 39 45;--ink:#f1f1f4;--onink:#1e1f24;--sub:#cfd0da;--line:#44454e;--line2:#3a3b43;--soft:#34353d;--hover:#30313a;--field:#2e2f36;--muted:#e0e1e8;--faint:#a8a9b6;--strong:#fff;--say:#e6e6ec;--ok:#6ad8a2;--oksoft:#173a27;--okline:#2f6e4c;--logo:#d3c8ff;--lost:#ff9b8f;--iamb:#ffc76b;--iblue:#8ab8ff;--iteal:#6fdcd0;--barline:#4d4572;--askbg:#17141f;--askline:#4d4572;--used:#565865;--bad:#c9372c;--acc:#9c85ff;--tint:#35304f;--onacc:#1e1f24;--warn:#ffc76b;--glow:0 0 0 1px rgb(156 133 255 / 14%),0 0 24px rgb(124 92 255 / 12%),0 16px 40px rgb(0 0 0 / 30%),inset 0 1px 0 rgb(255 255 255 / 6%)";
  const CSS = `
@font-face{font-family:"Schibsted Grotesk";src:url(schibsted-grotesk.woff2) format("woff2");font-weight:400 700;font-display:swap}
*{box-sizing:border-box}
html,body{margin:0;background:transparent;overflow:hidden}
body{padding:12px;font:400 14px/1.5 "Schibsted Grotesk",system-ui,-apple-system,"Segoe UI",sans-serif}
[hidden]{display:none!important}
.wrap{display:flex;flex-direction:column;gap:10px;width:860px;color:var(--ink)}
.wrap.small{width:auto;display:inline-flex}
.c{--a:1;position:relative;display:flex;flex-direction:column;background:rgb(var(--bgrgb) / var(--a));border:1px solid var(--line);border-radius:18px;box-shadow:var(--glow);overflow:hidden}
.c.sized{height:calc(100vh - 24px - var(--below,0px))}
button{all:unset;box-sizing:border-box;cursor:pointer;text-align:center}
button:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid rgb(124 92 255 / 45%);outline-offset:1px}
button[aria-disabled=true],button:disabled{opacity:.45;cursor:default}
svg:not(.logo){display:block;width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.logo{height:28px;width:64px;flex:none;display:block;margin:0 4px 0 2px;overflow:visible}
.chip{display:flex;align-items:center;gap:6px;height:34px;padding:0 10px;border:1px solid var(--line);border-radius:999px;background:var(--bg);font-size:13px;font-weight:500;color:var(--ink);white-space:nowrap}
.chip:hover:not([aria-disabled=true]){background:var(--hover)}
.chip.locked[aria-disabled=true]{opacity:1;cursor:default}
.ib{width:34px;height:34px;display:flex;align-items:center;justify-content:center;border-radius:999px;color:var(--muted)}
.ib:hover:not(:disabled){background:var(--soft)}
kbd{font:500 12px ui-monospace,monospace;background:var(--soft);border:1px solid var(--line);border-radius:6px;padding:2px 6px;color:var(--ink)}
.top{position:relative;padding:16px 20px 0;min-height:280px;max-height:min(60vh,520px);display:flex;flex-direction:column}
.c.sized .top{max-height:none;flex:1;min-height:0}
.tr{position:absolute;top:11px;right:14px;z-index:2;display:flex;align-items:center;gap:8px}
.net{display:flex;align-items:center;gap:8px;height:34px;padding:0 4px;color:var(--ok)}
.net svg{width:19px;height:19px}
.net button{display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:50%;background:var(--bad);color:#fff}
.net button svg{width:15px;height:15px;stroke-width:2.2}
.pass{display:flex;align-items:center;gap:7px;height:30px;padding:0 10px;border:1px solid var(--okline);border-radius:999px;background:var(--bg);color:var(--ok);font-size:13px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.pass .bar{width:96px;height:10px;border-radius:5px;background:var(--used);display:flex;overflow:hidden}.pass .bar span{background:var(--ok)}
.pass .of{font-weight:500;color:var(--sub)}
.pass.low{border-color:var(--iamb);color:var(--iamb)}.pass.low .bar span{background:var(--iamb)}
.pass.out{border-color:var(--bad);color:var(--bad)}
.body{flex:1;min-height:0;overflow:auto;overflow-wrap:anywhere;overscroll-behavior:contain;padding-bottom:10px}
.center{height:100%;min-height:248px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.ready{gap:7px;padding:0 60px 10px}
.ready h2{margin:0;font-size:17px;font-weight:600}
.ready p{margin:0;max-width:456px;font-size:13px;line-height:1.5;color:var(--sub)}
.start{display:flex;align-items:center;gap:8px;height:38px;padding:0 17px;margin-top:5px;border-radius:999px;background:var(--acc);color:var(--onacc);font-size:13px;font-weight:600}
.start svg{width:14px;height:14px}
.small-note{font-size:11.5px;line-height:1.4;color:var(--sub);max-width:520px}
.pill{display:flex;align-items:center;gap:10px;height:40px;padding:0 18px;border:1px solid var(--line);border-radius:999px;background:var(--soft);font-size:14px;font-weight:500}
.wv{display:inline-flex;align-items:center;gap:2px;flex:none;height:14px}
.wv i{width:3px;height:100%;border-radius:2px;background:currentColor;transform:scaleY(.22);animation:wv 1s ease-in-out infinite alternate}
.wv.still i{animation-play-state:paused}
.wv i:nth-child(2n){animation-duration:.7s;animation-delay:-.3s}.wv i:nth-child(3n){animation-duration:.85s;animation-delay:-.6s}.wv i:nth-child(5n){animation-duration:.6s;animation-delay:-.15s}
@keyframes wv{from{transform:scaleY(.22)}to{transform:scaleY(1)}}
.status{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--sub);margin-bottom:8px;min-height:28px;padding-right:330px}
.status .nm{font-weight:600}
.status .clk{font-variant-numeric:tabular-nums}
.status .ib{width:28px;height:28px}
.q{margin:0 0 8px;font-size:13px;color:var(--sub)}
.say{margin:0 0 10px;font-size:18px;line-height:1.5;color:var(--say)}.say b,li b{color:var(--strong);font-weight:650}
ul{margin:0 0 10px;padding-left:20px;font-size:15px;line-height:1.5}li{margin-bottom:2px;color:var(--say)}
pre{margin:0 0 8px;padding:10px 12px;border-radius:10px;background:var(--field);border:1px solid var(--line2);font:12.5px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ink);overflow:auto;white-space:pre}
.m{display:flex;align-items:center;gap:6px;font-size:13px;color:var(--sub)}.m.own{color:var(--ok)}.m svg{width:14px;height:14px}
.langs{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 6px}.langs .chip{height:28px}.langs .chip[aria-pressed=true]{background:var(--ink);color:var(--onink);border-color:var(--ink)}
.wait{display:block;height:14px;margin:4px 0 10px;border-radius:6px;background:var(--line);animation:sk 1.2s ease-in-out infinite alternate}
.wait:nth-of-type(2){width:90%}.wait:nth-of-type(3){width:58%}@keyframes sk{from{opacity:.45}to{opacity:1}}
.ended{gap:10px;padding-bottom:16px}
.ended .ok{width:44px;height:44px;border-radius:50%;background:var(--oksoft);color:var(--ok);display:flex;align-items:center;justify-content:center}
.ended h2{margin:0;font-size:20px;font-weight:600}.ended p{margin:0;font-size:14px;color:var(--sub)}
.two{display:flex;gap:8px;margin-top:4px}
.big{display:flex;align-items:center;gap:8px;height:44px;padding:0 20px;border-radius:999px;font-size:14px;font-weight:600}
.big.p{background:var(--acc);color:var(--onacc)}.big.s{border:1px solid var(--line);background:var(--bg);color:var(--ink)}
.notes{position:relative;height:0}
.notes>div{position:absolute;left:10px;right:10px;bottom:4px;display:flex;justify-content:center}
.note{display:flex;align-items:center;gap:8px;min-height:36px;padding:6px 14px;border:1px solid var(--okline);border-radius:12px;background:var(--bg);box-shadow:0 6px 20px rgb(0 0 0 / 14%);font-size:13px;font-weight:500;color:var(--ink);animation:note .25s ease-out}
.note.bad{border-color:var(--bad)}.note.warn{border-color:var(--iamb)}
.note svg{color:var(--ok)}.note.bad svg{color:var(--bad)}.note.warn svg{color:var(--iamb)}
@keyframes note{from{opacity:0;transform:translateY(6px)}}
@keyframes spin{to{transform:rotate(360deg)}}
.askw{padding:4px 10px 8px}
.ask{display:flex;align-items:center;gap:8px;height:54px;padding:0 8px;border:1px solid var(--askline);border-radius:999px;background:var(--askbg);color:#f4f2fb}
.ask:focus-within{box-shadow:0 0 0 3px rgb(124 92 255 / 38%)}
.ask input{all:unset;flex:1;min-width:0;height:40px;padding:0 4px;font-size:15px;color:#f4f2fb}
.ask input::placeholder{color:#bdb8d3;opacity:1}
.ask kbd{padding:3px 8px;border:1px solid #57507a;border-radius:7px;background:transparent;color:#cfcae3;font-size:12px;white-space:nowrap}
.cam{width:38px;height:38px;flex:none;display:flex;align-items:center;justify-content:center;border-radius:50%;background:#332c52;color:#8ab8ff}
.cam:hover{background:#403767}
.go{display:flex;align-items:center;justify-content:center;gap:7px;height:38px;flex:none;padding:0 16px 0 12px;border-radius:999px;background:#6a42fb;color:#fff;font-size:14px;font-weight:600;white-space:nowrap}
.go:hover{background:#7a56ff}.go.send{width:38px;padding:0}
.row{display:flex;align-items:center;gap:6px;padding:8px 10px;background:var(--tint);border-top:1px solid var(--barline)}
.row .drag{flex:1;display:flex;justify-content:center;app-region:drag}
.row .drag button{width:64px;height:30px;border-radius:999px;color:var(--sub);cursor:grab;display:flex;align-items:center;justify-content:center;app-region:no-drag}
.sep{width:1px;height:22px;background:var(--line);margin:0 2px}
.endb{width:40px;height:34px;border-radius:999px;background:var(--bad);color:#fff;display:flex;align-items:center;justify-content:center}
.endb:hover{filter:brightness(1.08)}
.pop{align-self:flex-start;background:var(--bg);border:1px solid var(--line);border-radius:14px;box-shadow:var(--glow);padding:8px;color:var(--ink)}
.pop.right{align-self:flex-end}
.lab{font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--sub);padding:6px 10px 4px}
.txt{margin:0;padding:4px 10px 8px;font-size:13px;line-height:1.45;color:var(--sub)}
.opt{display:flex;align-items:center;justify-content:flex-start;gap:10px;width:100%;min-height:44px;padding:6px 10px;border-radius:9px;text-align:left;font-size:14px;color:var(--ink)}
.opt:hover{background:var(--hover)}.opt[aria-selected=true]{background:var(--tint)}
.opt b{display:block;font-weight:600}.opt small{display:block;font-size:12px;color:var(--sub)}.opt .tick{margin-left:auto;color:var(--ok);font-weight:700}
.tile{width:34px;height:34px;border-radius:8px;display:flex;align-items:center;justify-content:center;flex:none;background:var(--tint);color:var(--acc)}
.sw{width:40px;height:24px;border-radius:12px;padding:2px;display:flex;flex:none;background:var(--line);justify-content:flex-start}
.sw[aria-checked=true]{background:var(--ok);justify-content:flex-end}
.sw span{width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgb(0 0 0 / 25%)}
.keys{display:grid;grid-template-columns:auto 1fr;gap:8px 12px;padding:2px 10px 8px;font-size:13px;align-items:center}
.ph{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:14px}
.ph b{font-weight:600}.ph>span{font-size:13px;color:var(--sub)}
.plan .ph.back{justify-content:flex-start}.plan .ph.back .ib{width:28px;height:28px;margin-left:-6px}
.big-h{display:flex;align-items:baseline;gap:8px;margin:6px 0 10px}.big-h strong{font-size:30px;font-weight:700;line-height:1.1}.big-h span{font-size:15px;color:var(--sub)}
.pbar{height:12px;border-radius:6px;background:var(--used);overflow:hidden}.pbar span{display:block;height:100%;background:var(--ok)}
.legend{display:flex;justify-content:space-between;margin-top:6px;font-size:13px;font-weight:600}
.legend span{display:flex;align-items:center;gap:6px}.legend i{width:9px;height:9px;border-radius:2px}
.legend .l{color:var(--ok)}.legend .l i{background:var(--ok)}.legend .u{color:var(--sub)}.legend .u i{background:var(--used)}
.facts{display:flex;flex-direction:column;margin-top:8px;font-size:13px;color:var(--sub)}
.txt0{margin:12px 0;font-size:13px;line-height:1.45;color:var(--sub)}
.big.wide{width:100%;justify-content:center;border-radius:10px}
.lab0{font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--sub);margin:12px 0 6px}
.added{display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:10px;background:var(--oksoft);color:var(--ok);font-size:13px;font-weight:600}
.det .tabs{display:flex;border-bottom:1px solid var(--line);margin:10px 0 12px}
.det .tab{flex:1;display:flex;align-items:center;justify-content:center;gap:7px;height:40px;font-size:14px;font-weight:500;color:var(--sub);border-bottom:2px solid transparent;margin-bottom:-1px}
.det .tab[aria-selected=true]{color:var(--acc);border-color:var(--acc);font-weight:600}.det .tab .tk{color:var(--ok);font-weight:700}
.det .dbody{display:flex;flex-direction:column;gap:12px}
.fld{display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:500;position:relative;min-width:0}
.fld input,.fld textarea,.own input{font:inherit;font-size:14px;font-weight:400;color:var(--ink);background:var(--field);border:1px solid var(--line);border-radius:10px;padding:10px 12px;resize:none;outline:none}
.fld input{height:40px;padding:0 12px}.fld input:focus,.fld textarea:focus{border-color:var(--acc)}
.row2{display:flex;justify-content:space-between;align-items:baseline}.row2 small{font-size:12px;font-weight:400;color:var(--sub)}
.sel{display:flex;align-items:center;gap:10px;width:100%;min-height:50px;padding:6px 10px;border:1px solid var(--line);border-radius:10px;background:var(--field);text-align:left;font-size:14px}
.sel .sw2{flex:1;min-width:0;font-weight:500}.sel .sw2 b{display:block;font-weight:500}.sel .sw2 small{display:block;font-size:12px;color:var(--sub);font-weight:400}
.tile.sm{width:30px;height:30px}
.drop2{position:absolute;left:0;right:0;top:calc(100% + 6px);z-index:5;background:var(--bg);border:1px solid var(--line);border-radius:12px;box-shadow:var(--glow);padding:6px;max-height:300px;overflow:auto}
.drop2 .dh{display:flex;justify-content:space-between;padding:4px 10px;font-size:12px;font-weight:600;color:var(--sub)}
.drop2 .opt small{display:block;font-size:12px;color:var(--sub)}.drop2 .up{color:var(--acc);font-weight:600}
.own{display:flex;gap:6px;padding:8px 4px 4px;margin-top:6px;border-top:1px solid var(--line2)}.own input{flex:1;min-width:0;height:40px;padding:0 12px}.own .big{height:40px}
.two2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.fail{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:9px;background:var(--soft);font-size:13px;font-weight:400;line-height:1.4}
.lnk{color:var(--acc);font-weight:600;font-size:13px;white-space:nowrap;text-decoration:underline}
.bad0{margin:0;font-size:13px;color:var(--bad)}
.fh{font-size:14px;font-weight:500}.fs{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px;color:var(--sub);margin-top:-8px}.fs svg{width:14px;height:14px}
.chips{display:flex;flex-wrap:wrap;gap:7px}
.tchip{height:36px;padding:0 13px;border:1px solid var(--line);border-radius:999px;font-size:13px;font-weight:500;color:var(--ink);background:var(--bg)}
.tchip[aria-pressed=true]{border-color:var(--acc);color:var(--acc);background:var(--tint)}
.acts{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}.acts .big{width:110px;justify-content:center;border-radius:10px}.acts .big.k{width:150px;background:var(--ink);color:var(--onink)}
.foot{margin:10px 0 0;font-size:13px;color:var(--sub)}
.calls .cl{width:272px;flex:none;background:var(--soft);border-right:1px solid var(--line);display:flex;flex-direction:column;min-height:0}
.clh{padding:14px 16px 8px}.clh b{font-size:15px;font-weight:600}.clh p{margin:4px 0 0;font-size:13px;color:var(--sub);line-height:1.4}
.cll{flex:1;overflow:auto;padding:4px 8px 8px}
.ci{display:flex;gap:8px;width:100%;padding:10px;border-radius:10px;text-align:left;align-items:flex-start}
.ci:hover{background:var(--hover)}.ci[aria-current=true]{background:var(--tint)}
.cit{flex:1;min-width:0}.cit b{display:block;font-size:13px;font-weight:600}.cit small{display:block;font-size:12.5px;color:var(--sub);margin-top:2px;line-height:1.4}
.ciw{display:flex;flex-direction:column;align-items:flex-end;font-size:12.5px;color:var(--sub);white-space:nowrap}
.pad{padding:8px}
.calls .cr{flex:1;min-width:0;display:flex;flex-direction:column;padding:14px 20px 0;min-height:0}
.crh{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}.crh h3{margin:0;font-size:17px;font-weight:600}.crh p{margin:2px 0 0;font-size:13px;color:var(--sub)}
.cr .tabs{display:flex;gap:20px;border-bottom:1px solid var(--line);margin:10px 0 0}.cr .tab{display:flex;align-items:center;gap:7px;height:38px;font-size:14px;font-weight:500;color:var(--sub);border-bottom:2px solid transparent;margin-bottom:-1px}
.cr .tab[aria-selected=true]{color:var(--acc);border-color:var(--acc);font-weight:600}
.crb{flex:1;overflow:auto;padding:12px 0 14px;scrollbar-width:thin}.cll{scrollbar-width:thin}
.hl{margin:4px 0 12px;font-size:18px;font-weight:600}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:12px}
.st{font-size:13px;font-weight:600;color:var(--sub);margin:6px 0 8px}.pt{display:block;font-size:14px;font-weight:600}.pd{margin:2px 0 12px;font-size:13.5px;color:var(--sub);line-height:1.45}
.qa{border-top:1px solid var(--line2);padding:10px 0}.qa b{display:block;font-size:14px;font-weight:600}.qa p{margin:2px 0 0;font-size:13.5px;color:var(--sub)}
.bub{max-width:86%;padding:10px 12px;border-radius:12px;background:var(--field);margin-bottom:10px}.bub small{display:block;font-size:12px;font-weight:600;color:var(--sub);margin-bottom:3px}.bub p{margin:0;font-size:14px;line-height:1.45}
.bub.me{margin-left:auto;background:var(--soft)}.bub.rc{max-width:100%;background:var(--tint)}.bub.rc small{color:var(--acc)}
.delask{margin:16px 0;padding:14px 16px;border:1px solid var(--bad);border-radius:12px}.delask b{font-size:15px}.delask p{margin:4px 0 12px;font-size:13.5px;color:var(--sub)}
.delask .big{height:38px;font-size:13px}.delask .big.e{background:var(--bad);color:#fff}
.said{display:flex;flex-direction:column;gap:6px;padding:12px 14px}
.said h3{margin:0;font-size:15px;font-weight:600}.said p{margin:0;font-size:13px;line-height:1.45;color:var(--sub)}
.said .two{justify-content:flex-end}.said .big{height:38px;font-size:13px;padding:0 16px}
.a{padding:16px 20px 18px}.a h2{margin:0 0 6px;font-size:16px;font-weight:650}.a p{margin:0 0 12px;color:var(--sub);font-size:14px}
.a .two{justify-content:flex-end}.a .big{height:40px}.a .big.e{background:var(--bad);color:#fff}
.asking .top,.asking .askw,.asking .row,.asking .notes{display:none}
.fold{display:flex;align-items:center;gap:8px;height:52px;padding:0 8px;background:rgb(var(--bgrgb) / var(--a));border:1px solid var(--line);border-radius:999px;box-shadow:var(--glow);app-region:drag}
.fold button{app-region:no-drag}
.fold .nm{font-size:13px;font-weight:600}.fold .clk{font-size:13px;color:var(--sub);font-variant-numeric:tabular-nums;margin-right:6px}
.fold .pass{height:34px}.fold .pass .bar{width:56px;height:8px;border-radius:4px}
.z{position:absolute;right:0;bottom:0;width:18px;height:18px;cursor:nwse-resize;touch-action:none}
.z::after{content:"";position:absolute;right:5px;bottom:5px;width:8px;height:8px;border:solid var(--faint);border-width:0 2px 2px 0;border-radius:0 0 4px}
@media(prefers-reduced-motion:reduce){.wv i{animation:none;transform:scaleY(.6)}.wait,.note{animation:none}}`;

  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = "") => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };
  /** Lines on a 24 by 24 grid. */
  const PICTURES = {
    shot: "M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3zM12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
    pause: "M7 5h3v14H7zM14 5h3v14h-3z",
    play: "M7 4v16l13-8z",
    left: "m15 18-6-6 6-6",
    right: "m9 18 6-6-6-6",
    less: "M5 12h14",
    open: "M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3",
    page: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7zM14 2v4a2 2 0 0 0 2 2h4M16 13H8M16 17H8",
    up: "M12 19V5M5 12l7-7 7 7",
    sparkle: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16v4M17 18h4",
    sun: "M12 4V2M12 22v-2M4.9 4.9 3.5 3.5M20.5 20.5l-1.4-1.4M4 12H2M22 12h-2M4.9 19.1l-1.4 1.4M20.5 3.5l-1.4 1.4M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10",
    moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
    eye: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
    fast: "M13 2 3 14h9l-1 8 10-12h-9z",
    balanced: "M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z",
    deep: "M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z",
    bag: "M20 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2zM16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2",
    chev: "m6 9 6 6 6-6",
    lock: "M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4",
    calls: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2",
    grip: "M5 9h.01M12 9h.01M19 9h.01M5 15h.01M12 15h.01M19 15h.01",
    dots: "M5 12h.01M12 12h.01M19 12h.01",
    end: "M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.8.7a2 2 0 0 1 1.7 2z",
    wifi: "M2 8.8a15 15 0 0 1 20 0M5 12.6a10.500 10.500 0 0 1 14 0M8.500 16.300a5.500 5.500 0 0 1 7 0M12 20h.01",
    nowifi:
      "M2 2l20 20M5 12.600a10.500 10.500 0 0 1 5-2.400M14.500 10.400A10.500 10.500 0 0 1 19 12.600M2 8.800a15 15 0 0 1 4.500-2.900M10.500 5.100A15 15 0 0 1 22 8.800M8.500 16.300a5.500 5.500 0 0 1 7 0M12 20h.01",
    again: "M21 12a9 9 0 1 1-2.6-6.4L21 8M21 3v5h-5",
    tick: "M20 6 9 17l-5-5",
    out: "M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6",
    focus: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4",
    upload: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12",
    bin: "M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6",
    chart: "M3 3v18h18M7 16v-4M12 16V8M17 16v-7",
    talk: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
    ai: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16v4M17 18h4",
    front: "M3 5h18v14H3zM3 9h18M6 7h.01M9 7h.01",
    back: "M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01",
    full: "M12 3 3 8l9 5 9-5zM3 12l9 5 9-5M3 16l9 5 9-5",
    cloud: "M17.5 19a4.5 4.5 0 0 0 .5-9 7 7 0 0 0-13.4 2A3.5 3.5 0 0 0 6 19z",
    data: "M4 20V11M10 20V4M16 20v-7M2 20h20",
    mobile: "M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2",
    design: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
    warn: "M12 9v4M12 17h.01M10.3 3.9 2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  };
  type Picture = keyof typeof PICTURES;
  /** Each field of work has its own picture. A field typed by the person gets the bag. */
  const FIELD_PICTURES: Record<string, Picture> = {
    "AI engineer": "ai",
    Frontend: "front",
    "Backend engineer": "back",
    "Full-stack": "full",
    "Cloud and DevOps": "cloud",
    "Data and ML": "data",
    Mobile: "mobile",
    "Product and design": "design",
  };
  const picture = (what: Picture) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
    line.setAttribute("d", PICTURES[what]);
    svg.append(line);
    return svg;
  };
  /** A button that is only a picture. Its name shows when pointed at, and is read out. */
  const named = (b: HTMLButtonElement, name: string, what: Picture) => {
    b.type = "button";
    b.title = name;
    b.setAttribute("aria-label", name);
    b.replaceChildren(picture(what));
    return b;
  };
  /** Presses made by scripts do not count. */
  const press = (n: HTMLElement, job: () => void) => n.addEventListener("click", (e) => e.isTrusted && job());
  const icon = (name: string, what: Picture, job: () => void, cls = "ib") => {
    const b = named(make("button", cls), name, what);
    press(b, job);
    return b;
  };
  const waves = (n: number) => {
    const w = make("span", "wv");
    w.setAttribute("aria-hidden", "true");
    for (let i = 0; i < n; i++) w.append(make("i"));
    return w;
  };
  let logos = 0;
  const logo = () => {
    const s = make("span");
    s.style.display = "contents";
    // Our own drawing, never anything that came from outside. Each copy gets its own gradient names: a folded copy is
    // hidden, and a gradient inside a hidden copy paints nothing for the others.
    const n = ++logos;
    s.innerHTML = LOGO.replaceAll("dxr-", `dxr${n}-`);
    return s;
  };

  const sheet = new CSSStyleSheet();
  sheet.replaceSync(CSS);
  document.adoptedStyleSheets = [sheet];

  // ── State ───────────────────────────────────────────────────────────────
  type Phase = "ready" | "starting" | "call" | "ended";
  let phase: Phase = "ready";
  let desk: Desk | null = null;
  let dark = false;
  /** For the next call, before it starts. During a call the page's view says them. */
  let nextField = "";
  let nextSpeed: Speed | null = null;
  let newest: CardView | null = null;
  let endedCall: { seconds: number; id: string } | null = null;
  let at: CardPlace = { x: 1, y: 1, solid: 90 };
  type Open = "speed" | "opacity" | "more" | "pass" | "buy" | "details" | "calls" | null;
  /** Past calls: the pages read so far, the call open on the right, and which tab it shows. */
  let past: Page<CallSummary> | null = null;
  let pastList: CallSummary[] = [];
  let pastSaid = "";
  let openCall: Call | null = null;
  let openId: string | null = null;
  let callTab: "how" | "talk" = "how";
  let deleting = false;
  /** The call details: what Save kept, and what the form holds until Save or Cancel. */
  let saved: Details = { ...NO_DETAILS };
  let draft: Details = { ...NO_DETAILS };
  let justSaved = false;
  let step: 1 | 2 | 3 = 1;
  let cvs: SavedCv[] | null = null;
  const briefs = new Map<string, CvBrief | { failed: string } | "reading">();
  let cvsOpen = false;
  let fieldsOpen = false;
  let uploading = false;
  let uploadSaid = "";
  /** New hours came in after the pass page was opened. */
  let passAdded = false;
  let open: Open = null;
  const live = () => phase === "call" && newest !== null;

  const wrap = make("div", "wrap");
  const card = make("section", "c");
  card.setAttribute("aria-label", "Recall cue card");
  const panels = make("div");
  panels.style.display = "contents";
  wrap.append(card, panels);

  const paint = () => {
    wrap.style.cssText = `${dark ? DARK : LIGHT}`;
    card.style.setProperty("--a", String(at.solid / 100));
    fold.style.setProperty("--a", String(at.solid / 100));
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
    named(theme, dark ? "Light mode" : "Dark mode", dark ? "sun" : "moon");
  };

  // ── The top: connection, light or dark, the pass ────────────────────────
  const top = make("div", "top");
  const tr = make("div", "tr");
  const net = make("div", "net");
  net.setAttribute("role", "status");
  const netIcon = make("span");
  const refresh = icon("Refresh the connection", "again", () => send({ card: "again" }), "");
  refresh.hidden = true;
  net.append(netIcon, refresh);
  const theme = icon("Dark mode", "moon", () => {
    dark = !dark;
    paint();
    send({ theme: dark ? "dark" : "light" });
  });
  const passChip = make("button", "pass");
  passChip.type = "button";
  const passBar = make("span", "bar");
  passBar.setAttribute("aria-hidden", "true");
  const passFill = make("span");
  passBar.append(passFill);
  const passPct = make("span");
  const passOf = make("span", "of");
  passChip.append(make("span", "", "Pass"), passBar, passPct, passOf);
  passChip.setAttribute("aria-expanded", "false");
  press(passChip, () => unfold(open === "pass" || open === "buy" ? null : "pass"));
  tr.append(net, theme, passChip);
  const body = make("div", "body");
  body.setAttribute("aria-live", "polite");
  body.tabIndex = -1;
  top.append(tr, body);

  /** How the pass stands now: during a call, what the page counts; before, what Recall said. */
  const passNow = () => {
    const p = desk?.pass;
    if (!p) return null;
    const left = live() && newest!.left !== null ? newest!.left : p.leftSeconds;
    return { ...p, leftSeconds: left };
  };
  const hours = (s: number) => {
    const h = s / 3600;
    return h >= 10 ? String(Math.round(h)) : (Math.floor(h * 10) / 10).toFixed(1).replace(/\.0$/, "");
  };
  const drawPass = () => {
    const p = passNow();
    passChip.hidden = !p || p.state === "unlimited";
    if (!p || p.state === "unlimited") return;
    const left = p.leftSeconds ?? 0;
    const pct = p.ofSeconds ? Math.round((left / p.ofSeconds) * 100) : 0;
    passFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    passPct.textContent = p.state === "none" ? "" : `${pct}%`;
    passOf.textContent = p.state === "none" ? "No pass yet" : `${hours(left)} of ${hours(p.ofSeconds)} h left`;
    const used = Math.max(0, p.ofSeconds - left);
    passChip.title = p.state === "none" ? "You have no pass yet" : `${hours(used)} h used, ${hours(left)} h left`;
    passChip.setAttribute(
      "aria-label",
      p.state === "none"
        ? "Your pass: none yet"
        : `Your pass: ${hours(left)} of ${hours(p.ofSeconds)} hours left, ${pct} percent. ${hours(used)} hours used`,
    );
    passChip.classList.toggle("low", left > 0 && left <= 1800);
    passChip.classList.toggle("out", left < 60);
    foldPass.hidden = false;
    foldFill.style.width = passFill.style.width;
    foldPassText.textContent = p.state === "none" ? "No pass" : `${pct}%, ${hours(left)} h left`;
  };

  // ── Notes above the ask bar ─────────────────────────────────────────────
  const notes = make("div", "notes");
  const noteBox = make("div");
  notes.append(noteBox);
  let noteLater: number | undefined;
  const note = (text: string, tone: "ok" | "warn" | "bad", ms?: number) => {
    clearTimeout(noteLater);
    const n = make("div", `note ${tone === "ok" ? "" : tone}`);
    n.setAttribute("role", "status");
    n.append(picture(tone === "ok" ? "tick" : "warn"), text);
    noteBox.replaceChildren(n);
    if (ms) noteLater = window.setTimeout(() => noteBox.replaceChildren(), ms);
  };

  // ── The ask bar ─────────────────────────────────────────────────────────
  const askw = make("div", "askw");
  const ask = make("form", "ask");
  const cam = icon("Take a screenshot (Alt S)", "shot", () => live() && send({ card: "shot" }), "cam");
  const typed = make("input");
  typed.placeholder = "Ask a question";
  typed.setAttribute("aria-label", "Ask a question");
  typed.maxLength = 500;
  const altT = make("kbd", "", "Alt T");
  altT.title = "Press Alt T to type here from any app";
  const help = make("button", "go");
  help.type = "submit";
  help.title = "Get an answer to what was just said (Alt A)";
  help.append(picture("sparkle"), "Help me now");
  const sendQ = make("button", "go send");
  sendQ.type = "submit";
  sendQ.title = "Send (Enter)";
  sendQ.setAttribute("aria-label", "Send question");
  sendQ.append(picture("up"));
  ask.append(cam, typed, altT, help, sendQ);
  askw.append(ask);
  const drawAsk = () => {
    const words = typed.value.trim() !== "";
    altT.hidden = help.hidden = words;
    sendQ.hidden = !words;
    const can = live();
    for (const b of [cam, help, sendQ]) {
      b.setAttribute("aria-disabled", String(!can));
      if (!can) b.title = "Start listening first";
    }
    if (can) {
      cam.title = "Take a screenshot (Alt S)";
      help.title = "Get an answer to what was just said (Alt A)";
      sendQ.title = "Send (Enter)";
    }
    cam.hidden = can && newest ? !newest.shots : !desk?.shots;
  };
  typed.addEventListener("input", drawAsk);
  ask.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!(e as SubmitEvent).isTrusted || !live()) return;
    const text = typed.value.trim();
    // An empty bar asks for help with what was just said.
    if (text) send({ typed: text });
    else send({ card: "help" });
    typed.value = "";
    drawAsk();
  });
  typed.addEventListener("keydown", (e) => e.key === "Escape" && typed.blur());

  // ── The bottom row ──────────────────────────────────────────────────────
  const row = make("div", "row");
  const fieldChip = make("button", "chip");
  fieldChip.type = "button";
  const fieldLead = make("span");
  const fieldName = make("span");
  fieldName.style.cssText = "max-width:180px;overflow:hidden;text-overflow:ellipsis";
  const fieldEnd = make("span");
  fieldChip.append(fieldLead, fieldName, fieldEnd);
  press(fieldChip, () => {
    if (live()) return;
    if (open === "details") return unfold(null);
    // The form opens on what was saved. Whatever was typed and not saved is gone, as after Cancel.
    draft = { ...saved, topics: [...saved.topics] };
    if (!draft.cvId && !draft.noCv) draft.cvId = cvs?.find((c) => c.next)?.id ?? null;
    if (draft.cvId && !briefs.has(draft.cvId)) {
      briefs.set(draft.cvId, "reading");
      send({ brief: draft.cvId });
    }
    const b = draft.cvId ? briefs.get(draft.cvId) : undefined;
    if (b && b !== "reading" && !("failed" in b)) fillFrom(b);
    cvsOpen = fieldsOpen = false;
    uploadSaid = "";
    unfold("details");
  });
  const speedChip = make("button", "chip");
  speedChip.type = "button";
  speedChip.setAttribute("aria-expanded", "false");
  const speedLead = make("span");
  const speedName = make("span");
  speedChip.append(speedLead, speedName, picture("chev"));
  press(speedChip, () => unfold(open === "speed" ? null : "speed"));
  const callsButton = icon("Past calls and summaries", "calls", () => {
    if (open === "calls") return unfold(null);
    past = null;
    pastList = [];
    pastSaid = "";
    send({ pastPage: 1 });
    unfold("calls");
  });
  callsButton.style.color = "var(--iblue)";
  const drag = make("div", "drag");
  const grip = named(make("button"), "Drag to move the card", "grip");
  grip.title = "Drag to move, or use the arrow keys";
  grip.addEventListener("keydown", (e) => {
    const to = { ArrowLeft: { x: 0 }, ArrowRight: { x: 1 }, ArrowUp: { y: 0 }, ArrowDown: { y: 1 } }[e.key];
    if (!to || !e.isTrusted) return;
    e.preventDefault();
    at = { ...at, ...to };
    send({ place: at });
  });
  drag.append(grip);
  const fadeChip = make("button", "chip");
  fadeChip.type = "button";
  fadeChip.setAttribute("aria-expanded", "false");
  const fadeNow = make("span");
  fadeNow.style.fontVariantNumeric = "tabular-nums";
  fadeChip.append(picture("eye"), fadeNow);
  fadeChip.firstElementChild!.setAttribute("style", "color:var(--iteal)");
  press(fadeChip, () => unfold(open === "opacity" ? null : "opacity"));
  const sep = make("span", "sep");
  sep.setAttribute("aria-hidden", "true");
  const pp = icon("Start listening", "play", () => (live() ? send({ card: "pause" }) : startCall()));
  const foldButton = icon("Fold the card to a small bar (Alt W)", "less", () => setSmall(true));
  const moreButton = icon("More", "dots", () => unfold(open === "more" ? null : "more"));
  moreButton.setAttribute("aria-expanded", "false");
  const endButton = icon("End call (Alt X)", "end", () => question("end"), "endb");
  endButton.firstElementChild!.setAttribute("style", "transform:rotate(135deg)");
  const rowLogo = logo();
  row.append(rowLogo, fieldChip, speedChip, callsButton, drag, fadeChip, sep, pp, foldButton, moreButton, endButton);

  const SPEEDS: { id: Speed; name: string; about: string }[] = [
    { id: "fast", name: "Fast", about: "Shortest wait. Good for quick, spoken questions." },
    { id: "balanced", name: "Balanced", about: "Quick start, stronger on screenshots and code." },
    { id: "deep", name: "Deep", about: "The most careful answers, for hard technical rounds." },
  ];
  const speedNow = () => (live() ? newest!.speed : nextSpeed);
  const fieldNow = () => (live() ? newest!.field : saved.field || nextField) || "General";
  const drawRow = () => {
    const on = live();
    const s = speedNow();
    speedChip.hidden = s === null;
    if (s) {
      const sp = SPEEDS.find((x) => x.id === s)!;
      speedLead.replaceChildren(picture(s));
      speedLead.firstElementChild!.setAttribute("style", "color:var(--iamb)");
      speedName.textContent = sp.name;
      speedChip.setAttribute("aria-label", `Answer speed: ${sp.name}`);
    }
    fieldName.textContent = fieldNow();
    fieldLead.replaceChildren(picture(FIELD_PICTURES[fieldNow()] ?? "bag"));
    fieldLead.firstElementChild!.setAttribute("style", "color:var(--acc)");
    fieldEnd.replaceChildren(picture(on ? "lock" : "chev"));
    fieldChip.title = on
      ? "Your field for this call. Change it after the call."
      : "Interview details: resume, job and focus area";
    fieldChip.setAttribute("aria-disabled", String(on));
    fieldChip.classList.toggle("locked", on);
    const paused = on && newest!.state === "paused";
    named(pp, !on ? "Start listening" : paused ? "Carry on (Alt P)" : "Pause (Alt P)", on && !paused ? "pause" : "play");
    pp.style.color = on && !paused ? "var(--iamb)" : "var(--ok)";
    pp.disabled = phase === "starting";
    endButton.hidden = !on;
    fadeNow.textContent = `${at.solid}%`;
    fadeChip.setAttribute("aria-label", `Opacity ${at.solid} percent`);
  };

  // ── Panels below the card ───────────────────────────────────────────────
  const solid = make("input");
  solid.type = "range";
  solid.min = "40";
  solid.max = "100";
  solid.style.cssText = "flex:1;accent-color:var(--acc)";
  solid.setAttribute("aria-label", "Opacity");
  const solidNow = make("span");
  solidNow.style.cssText = "width:40px;text-align:right;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums";
  solid.addEventListener("input", () => {
    at = { ...at, solid: Number(solid.value) };
    solidNow.textContent = `${at.solid}%`;
    paint();
    drawRow();
  });
  solid.addEventListener("change", () => send({ place: at }));
  const endsOn = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  };
  const buyButton = (text: string, job: () => void, out = false) => {
    const b = make("button", "big p wide", text);
    b.type = "button";
    if (out) b.append(picture("out"));
    press(b, job);
    return b;
  };
  function passPanel(): HTMLElement[] {
    const p = passNow();
    const head = make("div", "ph");
    head.append(make("b", "", "Your pass"), make("span", "", p?.name ?? ""));
    if (!p || p.state === "none") {
      return [
        head,
        make("p", "txt0", "You have no pass yet. Buy one on the Recall website, then start a call here."),
        ...(desk?.pass.selling ? [buyButton("Buy a pass", () => unfold("buy"))] : []),
      ];
    }
    const left = p.leftSeconds ?? 0;
    const used = Math.max(0, p.ofSeconds - left);
    const pct = p.ofSeconds ? Math.round((left / p.ofSeconds) * 100) : 0;
    const big = make("div", "big-h");
    big.append(make("strong", "", `${hours(left)} h`), make("span", "", "left"));
    const bar = make("div", "pbar");
    bar.setAttribute("aria-hidden", "true");
    const fill = make("span");
    fill.style.width = `${pct}%`;
    bar.append(fill);
    const legend = make("div", "legend");
    const l = make("span", "l");
    l.append(make("i"), `${hours(left)} h left, ${pct}%`);
    const u = make("span", "u");
    u.append(make("i"), `${hours(used)} h used, ${100 - pct}%`);
    legend.append(l, u);
    const facts = make("div", "facts");
    facts.append(make("span", "", `Bought: ${hours(p.ofSeconds)} h`));
    if (p.endsAt && endsOn(p.endsAt)) facts.append(make("span", "", `Ends ${endsOn(p.endsAt)}`));
    return [
      head,
      big,
      bar,
      legend,
      facts,
      make("p", "txt0", "Time counts only while Recall listens. Pause when you don't need answers."),
      ...(p.selling ? [buyButton("Buy more pass", () => unfold("buy"))] : []),
    ];
  }
  function buyPanel(): HTMLElement[] {
    const head = make("div", "ph back");
    head.append(icon("Back to your pass", "left", () => unfold("pass")), make("b", "", "Buy more pass"));
    const out: HTMLElement[] = [
      head,
      make("p", "txt0", "You pay on the Recall website, the same as today. This opens its pass page in your browser."),
      buyButton("Open the pass page", () => send({ open: "plan" }), true),
    ];
    if (passAdded) {
      const rule = make("div");
      rule.style.cssText = "border-top:1px solid var(--line2);margin:12px -4px 0";
      const ok = make("div", "added");
      ok.setAttribute("role", "status");
      ok.append(picture("tick"), "Pass added. Your new hours show here.");
      out.push(rule, make("div", "lab0", "When you come back"), ok);
    }
    return out;
  }
  const COMMON = ["Tell me about yourself", "Strengths and weaknesses", "Teamwork", "Handling conflict", "Why this company"];
  const briefOf = (d: Details) => {
    const b = !d.noCv && d.cvId ? briefs.get(d.cvId) : undefined;
    return b && b !== "reading" && !("failed" in b) ? b : null;
  };
  const input = (label: string, value: string, set: (v: string) => void, hint = "", rows = 0) => {
    const l = make("label", "fld");
    l.append(make("span", "", label));
    const box = rows ? make("textarea") : make("input");
    if (box instanceof HTMLTextAreaElement) box.rows = rows;
    box.value = value;
    box.placeholder = hint;
    box.addEventListener("input", () => set(box.value));
    l.append(box);
    return l;
  };
  const when = (c: SavedCv) =>
    c.next ? "Used on your last call" : `Added ${new Date(c.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
  const pickCv = (id: string | null) => {
    const was = draft.cvId;
    draft = { ...draft, cvId: id, noCv: id === null };
    cvsOpen = false;
    if (id && id !== was) {
      const b = briefs.get(id);
      if (!b || (b !== "reading" && "failed" in b)) {
        briefs.set(id, "reading");
        send({ brief: id });
      } else if (b !== "reading") fillFrom(b);
    }
    unfold("details");
  };
  const fillFrom = (b: CvBrief) => {
    if (!draft.summary) draft.summary = b.summary;
    if ((!draft.field || draft.field === "General") && b.fields[0]) draft.field = b.fields[0];
  };
  function detailsPanel(): HTMLElement[] {
    const head = make("div", "ph");
    head.append(make("b", "", "Before your meeting"), make("span", "", "Optional"));
    const tabs = make("div", "tabs");
    tabs.setAttribute("role", "tablist");
    const done = [
      !!(draft.cvId || draft.summary || draft.name),
      !!((draft.field && draft.field !== "General") || draft.role || draft.company || draft.job),
      !!(draft.topics.length || draft.more),
    ];
    (
      [
        [1, "Resume & projects", "page"],
        [2, "Target job & role", "bag"],
        [3, "Interview focus area", "focus"],
      ] as const
    ).forEach(([n, name, pic]) => {
      const t = make("button", "tab");
      t.type = "button";
      t.setAttribute("role", "tab");
      t.setAttribute("aria-selected", String(step === n));
      t.append(picture(pic), name);
      if (done[n - 1] && step !== n) t.append(make("span", "tk", "✓"));
      press(t, () => {
        step = n;
        cvsOpen = fieldsOpen = false;
        unfold("details");
      });
      tabs.append(t);
    });
    const body = make("div", "dbody");
    const b = briefOf(draft);
    if (step === 1) {
      body.append(input("Your full name", draft.name, (v) => (draft.name = v), desk?.name || "Your name"));
      const lab = make("div", "fld");
      lab.append(make("span", "", "Answers follow this CV"));
      const pick = make("button", "sel");
      pick.type = "button";
      pick.setAttribute("aria-expanded", String(cvsOpen));
      const cur = cvs?.find((c) => c.id === draft.cvId && !draft.noCv);
      const tile = make("span", "tile sm");
      tile.append(picture("page"));
      const words = make("span", "sw2");
      words.append(make("b", "", cur ? cur.name : "No CV, only my memory"), make("small", "", cur ? when(cur) : "Pick a saved CV or upload a new one"));
      pick.append(tile, words, picture("chev"));
      press(pick, () => {
        cvsOpen = !cvsOpen;
        if (cvsOpen && cvs === null) send({ list: "cvs" });
        unfold("details");
      });
      lab.append(pick);
      if (cvsOpen) {
        const list = make("div", "drop2");
        list.setAttribute("role", "listbox");
        list.setAttribute("aria-label", "Your saved CVs");
        const top = make("div", "dh");
        top.append(make("span", "", "Your saved CVs"), make("span", "", cvs ? `${cvs.length} of 5` : ""));
        list.append(top);
        if (cvs === null) list.append(make("p", "txt0", "Loading your CVs…"));
        for (const c of cvs ?? []) {
          const o = make("button", "opt");
          o.type = "button";
          o.setAttribute("role", "option");
          o.setAttribute("aria-selected", String(c.id === draft.cvId && !draft.noCv));
          const t2 = make("span", "tile sm");
          t2.append(picture("page"));
          const w = make("span");
          w.append(make("b", "", c.name), make("small", "", when(c)));
          o.append(t2, w, make("span", "tick", c.id === draft.cvId && !draft.noCv ? "✓" : ""));
          press(o, () => pickCv(c.id));
          list.append(o);
        }
        const none = make("button", "opt");
        none.type = "button";
        none.append(make("span", "", "No CV, only my memory"), make("span", "tick", draft.noCv ? "✓" : ""));
        press(none, () => pickCv(null));
        const file = make("input");
        file.type = "file";
        file.accept = ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        file.hidden = true;
        file.addEventListener("change", () => {
          const f = file.files?.[0];
          if (!f) return;
          if (f.size > 3 * 1024 * 1024) {
            uploadSaid = "That file is bigger than 3 MB. Choose a smaller one.";
            return unfold("details");
          }
          const r = new FileReader();
          r.onload = () => {
            const data = String(r.result).split(",")[1] ?? "";
            uploading = true;
            uploadSaid = "";
            send({ upload: { name: f.name, data } });
            unfold("details");
          };
          r.readAsDataURL(f);
        });
        const up = make("button", "opt up");
        up.type = "button";
        up.append(picture("upload"), uploading ? "Uploading…" : "Upload a new CV");
        up.disabled = uploading || (cvs?.length ?? 0) >= 5;
        if ((cvs?.length ?? 0) >= 5) up.title = "You have 5 CVs saved. Delete one on the Recall website first.";
        press(up, () => file.click());
        list.append(none, up, file);
        lab.append(list);
      }
      body.append(lab);
      if (uploadSaid) body.append(make("p", "bad0", uploadSaid));
      const state = !draft.noCv && draft.cvId ? briefs.get(draft.cvId) : undefined;
      const sumLab = make("div", "fld");
      const sh = make("span", "row2");
      sh.append("Summary of your CV");
      const pulled = b && draft.summary === b.summary;
      if (state === "reading") sh.append(make("small", "", "Reading your CV…"));
      else if (b) sh.append(make("small", "", pulled ? "Pulled from your CV. Review and edit" : "Edited by you"));
      sumLab.append(sh);
      if (state && state !== "reading" && "failed" in state) {
        const f = make("div", "fail");
        f.append(make("span", "", state.failed));
        const again = make("button", "lnk", "Try another CV");
        again.type = "button";
        press(again, () => {
          cvsOpen = true;
          unfold("details");
        });
        f.append(again);
        sumLab.append(f);
      }
      const ta = make("textarea");
      ta.rows = state && state !== "reading" && "failed" in state ? 3 : 5;
      ta.value = draft.summary;
      ta.placeholder =
        state && state !== "reading" && "failed" in state
          ? "Type a short summary of your work instead"
          : "Add a CV above and its summary shows here, or write your own";
      ta.setAttribute("aria-label", "Summary of your CV");
      ta.addEventListener("input", () => (draft.summary = ta.value));
      sumLab.append(ta);
      body.append(sumLab);
    } else if (step === 2) {
      const two = make("div", "two2");
      const fl = make("div", "fld");
      const fh = make("span", "row2");
      fh.append("Field of work");
      if (b?.fields.includes(draft.field)) fh.append(make("small", "", "From your CV"));
      fl.append(fh);
      const fp = make("button", "sel");
      fp.type = "button";
      fp.setAttribute("aria-expanded", String(fieldsOpen));
      const ft = make("span", "tile sm");
      const fieldName = draft.field || "General";
      ft.append(picture(FIELD_PICTURES[fieldName] ?? "bag"));
      fp.append(ft, make("span", "sw2", fieldName), picture("chev"));
      press(fp, () => {
        fieldsOpen = !fieldsOpen;
        unfold("details");
      });
      fl.append(fp);
      if (fieldsOpen) {
        const list = make("div", "drop2");
        list.setAttribute("role", "listbox");
        list.setAttribute("aria-label", "Field of work");
        const all = [...new Set([...(b?.fields ?? []), ...(desk?.fields.length ? desk.fields : ["General"])])];
        for (const f of all) {
          const o = make("button", "opt");
          o.type = "button";
          o.setAttribute("role", "option");
          o.setAttribute("aria-selected", String(f === fieldName));
          const t2 = make("span", "tile sm");
          t2.append(picture(FIELD_PICTURES[f] ?? "bag"));
          const w = make("span");
          w.append(make("b", "", f));
          if (b?.fields.includes(f)) w.append(make("small", "", "Fits your CV"));
          o.append(t2, w, make("span", "tick", f === fieldName ? "✓" : ""));
          press(o, () => {
            draft.field = f;
            fieldsOpen = false;
            unfold("details");
          });
          list.append(o);
        }
        const own = make("div", "own");
        const ti = make("input");
        ti.placeholder = "Not listed? Type your field";
        ti.setAttribute("aria-label", "Type your own field");
        ti.maxLength = 40;
        const use = make("button", "big s", "Use");
        use.type = "button";
        press(use, () => {
          const v = ti.value.replace(/\s+/g, " ").trim();
          if (v.length < 2) return;
          draft.field = v;
          fieldsOpen = false;
          unfold("details");
        });
        own.append(ti, use);
        list.append(own);
        fl.append(list);
      }
      two.append(fl, input("Role", draft.role, (v) => (draft.role = v), b?.roles[0] || "For example: Senior Backend Engineer"));
      body.append(
        two,
        input("Company", draft.company, (v) => (draft.company = v), "Who the meeting is with"),
        input(
          "Job responsibilities and description",
          draft.job,
          (v) => (draft.job = v),
          "Paste or type what the job involves: duties, requirements and tools",
          5,
        ),
      );
    } else {
      const okCv = b !== null;
      const topics = okCv && b.topics.length ? b.topics : COMMON;
      body.append(make("div", "fh", okCv && b.topics.length ? "Topics from your CV" : "What may they ask about?"));
      const sub = make("div", "fs");
      if (okCv && b.topics.length) {
        sub.append(picture("page"), `Found in ${cvName(draft) || "your CV"}. Tap the ones they may ask about`);
      } else {
        sub.append("Common topics for any interview. ");
        const add = make("button", "lnk", "Add your CV");
        add.type = "button";
        press(add, () => {
          step = 1;
          cvsOpen = true;
          unfold("details");
        });
        sub.append(add, " to get topics from your own work");
      }
      const chips = make("div", "chips");
      for (const t of topics) {
        const c = make("button", "tchip", t);
        c.type = "button";
        const on = draft.topics.includes(t);
        c.setAttribute("aria-pressed", String(on));
        press(c, () => {
          draft.topics = on ? draft.topics.filter((x) => x !== t) : [...draft.topics, t];
          unfold("details");
        });
        chips.append(c);
      }
      body.append(sub, chips, input("Anything else", draft.more, (v) => (draft.more = v), "Topics not in the list. For example: Node.js, PostgreSQL, payments", 2));
    }
    const actions = make("div", "acts");
    const cancel = make("button", "big s", "Cancel");
    cancel.type = "button";
    press(cancel, () => {
      draft = { ...saved, topics: [...saved.topics] };
      cvsOpen = fieldsOpen = false;
      uploadSaid = "";
      unfold(null);
    });
    const save = make("button", "big k", "Save");
    save.type = "button";
    press(save, () => {
      saved = { ...draft, topics: [...draft.topics] };
      justSaved = true;
      cvsOpen = fieldsOpen = false;
      send({ details: saved });
      unfold(null);
      drawRow();
      drawBody();
    });
    actions.append(cancel, save);
    const foot = make(
      "p",
      "foot",
      `Step ${step} of 3. Save keeps all three steps. All optional.${step === 1 ? " PDF or Word CVs, up to 3 MB." : ""}`,
    );
    return [head, tabs, body, actions, foot];
  }
  const dayOf = (iso: string) => {
    const d = new Date(iso);
    const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000);
    return days === 0 ? "Today" : days === 1 ? "Yesterday" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  };
  /** The package's HELP_BASIS, copied: a value shared with the app would split the card's bundle (see talk.ts). */
  const HELP_BASIS: Record<HelpBasis, string> = {
    memory: "From your memory",
    none: "Not on your CV",
    screen: "From your screenshot",
    cv: "From your CV",
  };
  const clockOf = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const openPast = (id: string) => {
    openId = id;
    openCall = null;
    deleting = false;
    send({ pastOpen: id });
    unfold("calls");
  };
  function callsPanel(): HTMLElement[] {
    const left = make("div", "cl");
    const top = make("div", "clh");
    top.append(make("b", "", "Past calls"));
    if (past && past.total)
      top.append(make("p", "", `${past.total} ${past.total === 1 ? "call" : "calls"}. Open one to see how it went and what was said.`));
    left.append(top);
    const list = make("div", "cll");
    list.setAttribute("role", "list");
    if (!past && !pastSaid) list.append(make("p", "txt0 pad", "Loading your calls…"));
    if (pastSaid && !pastList.length) list.append(make("p", "bad0 pad", pastSaid));
    for (const c of pastList) {
      const b = make("button", "ci");
      b.type = "button";
      b.setAttribute("role", "listitem");
      b.setAttribute("aria-current", String(c.id === openId));
      const t = make("span", "cit");
      t.append(make("b", "", `${c.title}${c.company ? `, ${c.company}` : ""}`), make("small", "", c.ended ? c.headline || "Too little was heard to say how it went" : "Not ended yet"));
      const w = make("span", "ciw");
      w.append(make("small", "", dayOf(c.createdAt)), make("small", "", c.ended ? `${Math.max(1, Math.round(c.seconds / 60))} min` : ""));
      b.append(t, w);
      press(b, () => openPast(c.id));
      list.append(b);
    }
    // More calls come in as the list is scrolled to its end, ten at a time, as on the website.
    list.addEventListener("scroll", () => {
      if (!past || past.page >= past.totalPages) return;
      if (list.scrollTop + list.clientHeight >= list.scrollHeight - 40) {
        const next = past.page + 1;
        past = { ...past, page: next };
        send({ pastPage: next });
      }
    });
    left.append(list);
    const right = make("div", "cr");
    if (past && !past.total) {
      const none = make("div", "center");
      none.append(make("b", "", "Past calls"), make("p", "txt0", "Your calls show here once they end, with how they went and what was said."));
      right.append(none);
      return [left, right];
    }
    if (!openId) {
      right.append(make("p", "txt0 pad", pastList.length ? "Open a call to see how it went and what was said." : ""));
      return [left, right];
    }
    const call = openCall;
    if (!call) {
      right.append(make("p", "txt0 pad", pastSaid || "Opening the call…"));
      return [left, right];
    }
    const head = make("div", "crh");
    const words = make("div");
    const minutes = Math.round(call.seconds / 60);
    words.append(
      make("h3", "", `${call.title}${call.company ? `, ${call.company}` : ""}`),
      make(
        "p",
        "",
        `${dayOf(call.createdAt)}. ${minutes ? `${minutes} ${minutes === 1 ? "minute" : "minutes"}` : "Under a minute"}, ${call.helped} ${call.helped === 1 ? "question" : "questions"} answered.`,
      ),
    );
    head.append(words, icon("Delete this call", "bin", () => {
      deleting = true;
      unfold("calls");
    }));
    right.append(head);
    if (deleting) {
      const ask = make("div", "delask");
      ask.setAttribute("role", "alertdialog");
      ask.append(make("b", "", "Delete this call?"), make("p", "", "The conversation, the answers and the remarks go for good."));
      const two = make("div", "two");
      const no = make("button", "big s", "Cancel");
      no.type = "button";
      press(no, () => {
        deleting = false;
        unfold("calls");
      });
      const yes = make("button", "big e", "Delete call");
      yes.type = "button";
      press(yes, () => send({ pastDelete: call.id }));
      two.append(no, yes);
      ask.append(two);
      right.append(ask);
      no.focus();
      return [left, right];
    }
    const tabs = make("div", "tabs");
    tabs.setAttribute("role", "tablist");
    for (const [id, name, pic] of [
      ["how", "How it went", "chart"],
      ["talk", "Conversation", "talk"],
    ] as const) {
      const t = make("button", "tab");
      t.type = "button";
      t.setAttribute("role", "tab");
      t.setAttribute("aria-selected", String(callTab === id));
      t.append(picture(pic), name);
      press(t, () => {
        callTab = id;
        unfold("calls");
      });
      tabs.append(t);
    }
    right.append(tabs);
    const body = make("div", "crb");
    if (callTab === "how") {
      const r = call.remarks;
      if (!r) body.append(make("p", "txt0", "Too little was heard to say how it went."));
      else {
        body.append(make("h4", "hl", r.headline));
        const cols = make("div", "cols");
        const side = (title: string, empty: string, points: { title: string; detail: string }[]) => {
          const c = make("div");
          c.append(make("div", "st", title));
          if (!points.length) c.append(make("p", "txt0", empty));
          for (const p of points) c.append(make("b", "pt", p.title), make("p", "pd", p.detail));
          return c;
        };
        cols.append(
          side("What went well", "Nothing stood out from what was heard.", r.well),
          side("Work on this", "Nothing to change from what was heard.", r.improve),
        );
        body.append(cols);
        if (r.questions.length) {
          body.append(make("div", "st", "What you were asked"));
          for (const q of r.questions) {
            const row = make("div", "qa");
            row.append(make("b", "", q.question), make("p", "", `${q.note}${q.again ? " Worth practising again." : ""}`));
            body.append(row);
          }
        }
        if (call.remarksBy === "rules") body.append(make("p", "txt0", "These remarks come from simple built-in checks, not from an AI."));
      }
    } else {
      const talk = call.talk;
      if (!talk?.lines.length) {
        body.append(
          make(
            "p",
            "txt0",
            !talk
              ? "Nothing was kept from this call. Calls from before the conversation was kept have only their remarks."
              : "Nothing was heard on this call.",
          ),
        );
      } else {
        const other = call.sample || call.kind === "interview" ? "Interviewer" : "Other side";
        const names = { them: other, me: "You", room: "Someone" } as const;
        for (const e of woven(talk, call.moments, call.createdAt)) {
          if ("moment" in e) {
            const m = e.moment;
            const box = make("div", "bub rc");
            box.append(make("small", "", `What Recall suggested. ${HELP_BASIS[m.basis]}`), make("p", "", m.say.replaceAll("**", "") || m.points.join(". ")));
            body.append(box);
          } else {
            const box = make("div", `bub ${e.line.who}`);
            box.append(make("small", "", `${names[e.line.who]}${e.line.at !== undefined ? `, ${clockOf(e.line.at)}` : ""}`), make("p", "", e.line.text));
            body.append(box);
          }
        }
        body.append(make("p", "txt0", "Only you can see this. It is kept until you delete the call."));
      }
    }
    right.append(body);
    return [left, right];
  }
  let othersNow: Others | undefined;
  const unfold = (to: Open) => {
    open = to;
    speedChip.setAttribute("aria-expanded", String(to === "speed"));
    fadeChip.setAttribute("aria-expanded", String(to === "opacity"));
    moreButton.setAttribute("aria-expanded", String(to === "more"));
    passChip.setAttribute("aria-expanded", String(to === "pass" || to === "buy"));
    if (!to) return panels.replaceChildren();
    const pop = make("div", "pop");
    callsButton.setAttribute("aria-expanded", String(to === "calls"));
    if (to === "calls") {
      pop.classList.add("calls");
      pop.style.cssText = "width:860px;height:470px;padding:0;display:flex;overflow:hidden";
      pop.append(...callsPanel());
      panels.replaceChildren(pop);
      return;
    }
    if (to === "details") {
      pop.classList.add("det");
      pop.style.cssText = "width:584px;margin-left:52px;padding:14px 18px 14px";
      pop.append(...detailsPanel());
      panels.replaceChildren(pop);
      return;
    }
    if (to === "pass" || to === "buy") {
      pop.classList.add("right", "plan");
      pop.style.cssText = "width:338px;padding:14px 18px 16px";
      pop.append(...(to === "pass" ? passPanel() : buyPanel()));
      panels.replaceChildren(pop);
      return;
    }
    if (to === "speed") {
      pop.setAttribute("role", "listbox");
      pop.setAttribute("aria-label", "Answer speed");
      pop.style.cssText = "width:300px;margin-left:230px";
      pop.append(
        make("div", "lab", "Answer speed"),
        ...SPEEDS.map((s) => {
          const o = make("button", "opt");
          o.type = "button";
          o.setAttribute("role", "option");
          const on = speedNow() === s.id;
          o.setAttribute("aria-selected", String(on));
          const tile = make("span", "tile");
          tile.append(picture(s.id));
          const text = make("span");
          text.append(make("b", "", s.name), make("small", "", s.about));
          o.append(tile, text, make("span", "tick", on ? "✓" : ""));
          press(o, () => {
            if (live()) send({ speed: s.id });
            else {
              nextSpeed = s.id;
              send({ speed: s.id });
            }
            unfold(null);
            drawRow();
          });
          return o;
        }),
      );
    } else if (to === "opacity") {
      pop.classList.add("right");
      pop.style.cssText = "width:280px;margin-right:130px";
      solid.value = String(at.solid);
      solidNow.textContent = `${at.solid}%`;
      const line = make("label");
      line.style.cssText = "display:flex;align-items:center;gap:10px;padding:6px 10px";
      line.append(solid, solidNow);
      pop.append(make("div", "lab", "Opacity"), line, make("p", "txt", "Lower it to see your call through the card."));
    } else {
      pop.classList.add("right");
      pop.style.cssText = "width:320px";
      const others = make("div", "opt");
      others.style.cssText = "cursor:default;align-items:flex-start";
      const words = make("span");
      words.append(
        make("span", "", "Show the card to others"),
        make("small", "", "Off: the card and its panels stay out of a shared screen."),
      );
      (words.firstElementChild as HTMLElement).style.display = "block";
      const sw = make("button", "sw");
      sw.type = "button";
      sw.setAttribute("role", "switch");
      sw.setAttribute("aria-label", "Show the card to others");
      sw.setAttribute("aria-checked", String(othersNow?.see ?? false));
      sw.append(make("span"));
      sw.style.marginLeft = "auto";
      sw.disabled = !othersNow;
      if (!othersNow) sw.title = "During a call";
      press(sw, () => (othersNow?.see ? send({ others: false }) : question("others")));
      others.append(words, sw);
      const keys = make("div", "keys");
      for (const [k, what] of [
        ["Alt X", "Start or end a call"],
        ["Alt A", "Help me now"],
        ["Alt S", "Screenshot"],
        ["Alt P", "Pause or carry on"],
        ["Alt W", "Fold or open the card"],
      ] as const)
        keys.append(make("kbd", "", k), make("span", "", what));
      const rule = make("div");
      rule.style.cssText = "border-top:1px solid var(--line2);margin:4px 6px";
      pop.append(make("div", "lab", "Moved here from the top bar"), others, rule, make("div", "lab", "Shortcuts, in any app"), keys);
    }
    panels.replaceChildren(pop);
  };
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (open) unfold(null);
    else if (saidNow) shut();
  });

  // ── A message that ends an action, below the card ───────────────────────
  let saidNow: Said | null = null;
  const shut = () => {
    saidNow = null;
    panels.replaceChildren();
  };
  const say = (s: Said) => {
    open = null;
    saidNow = s;
    const pop = make("div", "pop said");
    pop.setAttribute("role", s.good ? "status" : "alertdialog");
    pop.style.cssText = `width:420px;margin-left:auto;margin-right:auto;border-color:${s.good ? "var(--okline)" : "var(--bad)"}`;
    const h = make("h3");
    h.append(s.good ? "" : "", s.title);
    const buttons = make("div", "two");
    const ok = make("button", `big ${s.act ? "s" : "p"}`, "OK");
    ok.type = "button";
    press(ok, shut);
    buttons.append(ok);
    if (s.act) {
      const act = make("button", "big p", s.act === "buy" ? "Buy more pass" : "Try again");
      act.type = "button";
      press(act, () => {
        shut();
        if (s.act === "buy") send({ open: "plan" });
        else startCall();
      });
      buttons.append(act);
    }
    pop.append(h, make("p", "", s.text), buttons);
    panels.replaceChildren(pop);
    ok.focus();
  };

  // ── Asking before something only this person sees ───────────────────────
  const dialog = make("div", "a");
  dialog.hidden = true;
  dialog.setAttribute("role", "alertdialog");
  const title = make("h2");
  const why = make("p");
  const no = make("button", "big s", "Cancel");
  no.type = "button";
  const yes = make("button", "big p");
  yes.type = "button";
  const pick = make("div", "two");
  pick.append(no, yes);
  dialog.append(title, why, pick);
  const QUESTIONS = {
    others: {
      title: "Show your cue card to others?",
      why: "People on the call will see this card and your answers if you share your whole screen.",
      yes: "Show it to them",
      say: { others: true },
    },
    end: {
      title: "End this call?",
      why: "Recall stops listening and writes how it went. Cancel brings your card back.",
      yes: "End call",
      say: { card: "end" },
    },
  } as const satisfies Record<string, { title: string; why: string; yes: string; say: FromDesk }>;
  let asked: keyof typeof QUESTIONS | null = null;
  const question = (what: keyof typeof QUESTIONS | null) => {
    if (what === asked) return;
    const was = asked;
    asked = what;
    const q = what && QUESTIONS[what];
    if (q) {
      if (small) setSmall(false);
      unfold(null);
      title.textContent = q.title;
      dialog.setAttribute("aria-label", q.title);
      why.textContent = q.why;
      yes.textContent = q.yes;
      yes.classList.toggle("e", what === "end");
    }
    dialog.hidden = !q;
    card.classList.toggle("asking", !!q);
    // While it asks, the app keeps this window out of a shared screen even when others may see the card.
    if ((what ?? was) === "end") send({ asking: what === "end" });
    (q ? no : endButton).focus();
  };
  press(no, () => question(null));
  press(yes, () => {
    if (!asked) return;
    send(QUESTIONS[asked].say);
    if (asked === "others") question(null);
    else yes.textContent = "Ending…";
  });
  dialog.addEventListener("keydown", (e) => e.key === "Escape" && question(null));

  // ── Folded to a small bar ───────────────────────────────────────────────
  const fold = make("section", "fold");
  fold.setAttribute("aria-label", "Recall cue card, folded");
  fold.hidden = true;
  const foldWaves = waves(5);
  const foldName = make("span", "nm");
  const foldClock = make("span", "clk");
  const foldPass = make("span", "chip pass");
  const foldBar = make("span", "bar");
  const foldFill = make("span");
  foldBar.append(foldFill);
  const foldPassText = make("span");
  foldPass.append(foldBar, foldPassText);
  const foldPp = icon("Pause", "pause", () => (live() ? send({ card: "pause" }) : startCall()));
  const foldOpen = icon("Open the card (Alt W)", "open", () => setSmall(false));
  const foldEnd = icon("End call (Alt X)", "end", () => question("end"), "endb");
  foldEnd.firstElementChild!.setAttribute("style", "transform:rotate(135deg)");
  fold.append(logo(), foldWaves, foldName, foldClock, foldPass, foldPp, foldOpen, foldEnd);
  let small = false;
  const setSmall = (to: boolean) => {
    small = to;
    if (to) unfold(null);
    card.hidden = to;
    fold.hidden = !to;
    wrap.classList.toggle("small", to);
    send({ small: to });
    drawFold();
  };

  // ── Size: the corner follows the pointer, twice to fit the answer again ──
  const corner = make("button", "z");
  corner.type = "button";
  corner.title = "Drag to change the size. Press twice to fit the answer again";
  corner.setAttribute("aria-label", "Change the size of the card. Use the arrow keys");
  const shape = (size: { w: number; h: number } | null) => {
    card.classList.toggle("sized", size !== null);
    send({ size });
  };
  let held: { x: number; y: number; w: number; h: number } | null = null;
  corner.addEventListener("pointerdown", (e) => {
    if (!e.isTrusted) return;
    held = { x: e.screenX, y: e.screenY, w: innerWidth, h: innerHeight };
    corner.setPointerCapture(e.pointerId);
  });
  corner.addEventListener("pointermove", (e) => {
    if (!held || Math.hypot(e.screenX - held.x, e.screenY - held.y) < 3) return;
    shape({ w: held.w + e.screenX - held.x, h: held.h + e.screenY - held.y });
  });
  const release = () => (held = null);
  corner.addEventListener("pointerup", release);
  corner.addEventListener("pointercancel", release);
  corner.addEventListener("dblclick", (e) => e.isTrusted && shape(null));
  corner.addEventListener("keydown", (e) => {
    const by = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
    if (!by) return;
    e.preventDefault();
    shape({ w: innerWidth + by[0]!, h: innerHeight + by[1]! });
  });

  card.append(top, dialog, notes, askw, row, corner);
  wrap.prepend(fold);

  // ── What the card says ──────────────────────────────────────────────────
  const drawNet = () => {
    const v = live() ? newest! : null;
    const lost = !!v?.lost;
    const busy = !!v?.broken && !lost;
    const name = lost ? "No connection" : busy ? "Reconnecting…" : "Connected";
    net.setAttribute("aria-label", name);
    net.title = name;
    net.style.color = lost ? "var(--lost)" : busy ? "var(--iamb)" : "var(--ok)";
    const pic = picture(lost ? "nowifi" : busy ? "again" : "wifi");
    if (busy) pic.style.animation = "spin 1s linear infinite";
    netIcon.replaceChildren(pic);
    refresh.hidden = !lost;
  };
  const statusOf = (v: CardView) => {
    const lost = v.lost;
    const busy = v.broken && !lost;
    const paused = v.state === "paused";
    return {
      tone: lost ? "var(--lost)" : busy || paused ? "var(--iamb)" : "var(--ok)",
      still: lost || busy || paused,
      name: v.starting ? "Starting" : lost || busy ? "Not listening" : paused ? "Paused" : "Listening",
      fold: v.starting ? "Starting" : lost ? "No connection" : busy ? "Reconnecting" : paused ? "Paused" : "Listening",
    };
  };
  const drawFold = () => {
    const v = live() ? newest! : null;
    if (v) {
      const s = statusOf(v);
      foldWaves.style.color = s.tone;
      foldWaves.classList.toggle("still", s.still);
      foldName.style.color = s.tone;
      foldName.textContent = s.fold;
      foldClock.textContent = v.clock;
      named(foldPp, v.state === "paused" ? "Carry on (Alt P)" : "Pause (Alt P)", v.state === "paused" ? "play" : "pause");
      foldPp.style.color = v.state === "paused" ? "var(--ok)" : "var(--iamb)";
    } else {
      foldWaves.classList.add("still");
      foldWaves.style.color = "var(--sub)";
      foldName.style.color = "var(--sub)";
      foldName.textContent = phase === "ended" ? "Call ended" : "Ready";
      foldClock.textContent = "";
      named(foldPp, "Start listening", "play");
      foldPp.style.color = "var(--ok)";
    }
    foldEnd.hidden = !v;
  };

  // Answers, earlier and later.
  let was = "";
  let keptAnswers: CardView[] = [];
  let shown: number | null = null;
  let wide = false;
  const turnTo = (by: number) => {
    const v = newest;
    if (!v) return;
    const all = v.id || !v.asked ? keptAnswers : [...keptAnswers, v];
    const now = Math.min(shown ?? all.length - 1, all.length - 1);
    const to = Math.min(all.length - 1, Math.max(0, now + by));
    if (all.length < 2 || to === now) return;
    shown = to === all.length - 1 ? null : to;
    drawBody();
    body.scrollTop = 0;
  };
  body.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") turnTo(-1);
    else if (e.key === "ArrowRight") turnTo(1);
  });
  const words = (text: string, tag: "p" | "li" = "p") => {
    const p = make(tag, tag === "p" ? "say" : "");
    text.split("**").forEach((t, i) => t && p.append(i % 2 ? make("b", "", t) : t));
    return p;
  };
  const lines = (marked: string) => {
    const out: HTMLElement[] = [];
    for (const l of marked.split("\n").filter((x) => x.trim())) {
      if (!l.startsWith("- ")) {
        out.push(words(l));
        continue;
      }
      if (out.at(-1)?.tagName !== "UL") out.push(make("ul"));
      out.at(-1)!.append(words(l.slice(2), "li"));
    }
    return out;
  };
  const languages = (v: CardView) => {
    const list = make("div", "langs");
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", "Language of the code");
    list.append(
      ...v.langs
        .filter((l) => wide || l.near || l.on)
        .map((l) => {
          const b = make("button", "chip", l.name === v.turning ? `Writing ${l.name}` : l.name);
          b.type = "button";
          b.ariaPressed = String(l.on);
          b.disabled = v.turning !== "" || v !== newest;
          press(b, () => l.on || send({ language: l.name }));
          return b;
        }),
    );
    if (v.langs.some((l) => !l.near && !l.on)) {
      const more = make("button", "chip", wide ? "Fewer" : "More");
      more.type = "button";
      press(more, () => {
        wide = !wide;
        list.replaceWith(languages(v));
      });
      list.append(more);
    }
    return list;
  };
  const filled = () => saved.field !== "" || saved.role !== "" || saved.company !== "" || saved.cvId !== null || saved.summary !== "";
  const cvName = (d: Details) => (d.noCv ? "" : (cvs?.find((c) => c.id === d.cvId)?.name ?? ""));
  const readyText = () =>
    filled()
      ? `${justSaved ? "Details saved. " : ""}${saved.role || fieldNow()}${cvName(saved) ? `, with ${cvName(saved)}` : ", from your memory only"}. Recall starts listening when you press Start, and your pass time only runs while it listens.`
      : "Add your CV and the job below, and every answer comes from your own work and fits the role.";
  const drawBody = () => {
    if (phase === "ready" || phase === "starting") {
      const box = make("div", "center ready");
      const start = make("button", "start");
      start.type = "button";
      start.append(picture("play"), phase === "starting" ? "Starting…" : "Start listening");
      start.disabled = phase === "starting";
      press(start, startCall);
      const alt = make("span", "small-note");
      alt.append("or press ", make("kbd", "", "Alt X"), " from any app");
      box.append(
        make("h2", "", filled() && saved.company ? `Ready for ${saved.company}` : "Ready when you are"),
        make("p", "", readyText()),
        start,
        alt,
        make("span", "small-note", "By starting, you confirm that notes and AI help are allowed on this call."),
      );
      body.replaceChildren(box);
      return;
    }
    if (phase === "ended") {
      const box = make("div", "center ended");
      box.setAttribute("role", "status");
      const ok = make("span", "ok");
      ok.append(picture("tick"));
      const p = passNow();
      const mins = Math.max(1, Math.round((endedCall?.seconds ?? 0) / 60));
      const left =
        p && p.state !== "unlimited" && p.leftSeconds !== null
          ? ` You have ${hours(p.leftSeconds)} h left on your pass.`
          : "";
      const two = make("div", "two");
      const see = make("button", "big p");
      see.type = "button";
      see.append(picture("calls"), "See how it went");
      press(see, () => {
        if (!endedCall) return;
        past = null;
        pastList = [];
        pastSaid = "";
        callTab = "how";
        send({ pastPage: 1 });
        openPast(endedCall.id);
      });
      const again = make("button", "big s");
      again.type = "button";
      again.append(picture("play"), "Start a new call");
      press(again, startCall);
      two.append(see, again);
      box.append(ok, make("h2", "", "Call ended"), make("p", "", `${mins} min on this call.${left}`), two);
      body.replaceChildren(box);
      return;
    }
    const v = newest;
    if (!v) return;
    const s = statusOf(v);
    const all = v.id || !v.asked ? keptAnswers : [...keptAnswers, v];
    const now = Math.min(shown ?? all.length - 1, all.length - 1);
    const one = all[now];
    const blank = !one || (!one.asked && !one.say && !one.points.length && !one.code);
    if (blank && !(v.writing && v.asked)) {
      const box = make("div", "center");
      box.style.gap = "10px";
      const pill = make("div", "pill");
      pill.setAttribute("role", "status");
      const w = waves(9);
      w.style.cssText = `color:${s.tone};height:18px`;
      w.classList.toggle("still", s.still);
      pill.append(
        w,
        v.lost
          ? "Connection lost. Recall can't hear the call."
          : v.broken
            ? "Reconnecting to the call…"
            : v.starting
              ? "Starting…"
              : v.state === "paused"
                ? "Paused. Press play to carry on."
                : v.writing
                  ? "Question heard. Writing your answer…"
                  : "Listening to the call…",
      );
      const sub = make(
        "p",
        "",
        v.lost
          ? "Press the refresh icon at the top to reconnect."
          : v.broken
            ? "This takes a few seconds."
            : "Answers show here when someone asks you something.",
      );
      sub.style.cssText = "margin:0;font-size:13px;color:var(--sub)";
      box.append(pill, sub);
      body.replaceChildren(box);
      return;
    }
    const answer = one ?? v;
    const head = make("div", "status");
    const w = waves(5);
    w.style.color = s.tone;
    w.classList.toggle("still", s.still);
    const nm = make("span", "nm", s.name);
    nm.style.color = s.tone;
    head.append(w, nm, make("span", "clk", v.clock));
    if (all.length > 1) {
      const before = icon("Earlier answer", "left", () => turnTo(-1));
      before.style.marginLeft = "8px";
      before.disabled = now <= 0;
      const after = icon("Later answer", "right", () => turnTo(1));
      after.disabled = now >= all.length - 1;
      head.append(before, make("span", "", `${now + 1} of ${all.length}`), after);
    }
    const parts: HTMLElement[] = [head];
    if (answer.asked) parts.push(make("p", "q", `Asked: ${answer.asked}`));
    const listed = answer.marked.includes("\n");
    if (listed) parts.push(...lines(answer.marked));
    else if (answer.say) parts.push(words(answer.marked || answer.say));
    if (answer.points.length && !listed) {
      const list = make("ul");
      list.append(...answer.points.map((p) => make("li", "", p)));
      parts.push(list);
    }
    if (answer.code) {
      if (answer.langs.length > 1) parts.push(languages(answer));
      parts.push(make("pre", "", answer.code));
    }
    if (answer.basis) {
      const from = make("p", "m");
      const own = /^From your (CV|memory)/.test(answer.basis);
      if (own) from.classList.add("own");
      from.append(...(own ? [picture("page")] : []), make("span", "", answer.basis));
      parts.push(from);
    }
    if (answer.writing && !answer.say && !answer.points.length) parts.push(...[1, 2, 3].map(() => make("i", "wait")));
    body.replaceChildren(...parts);
  };
  const drawAll = () => {
    drawNet();
    drawPass();
    drawAsk();
    drawRow();
    drawBody();
    drawFold();
  };
  const drawView = (v: CardView) => {
    const changed = JSON.stringify({ ...v, clock: "", left: v.left === null ? null : v.left > 0 });
    const first = phase !== "call";
    phase = "call";
    if (first) {
      keptAnswers = [];
      shown = null;
      if (open === "speed") unfold(null);
      note("Recall is listening. Your pass time is counting now.", "ok", 2600);
    }
    if (v.asked !== newest?.asked) shown = null;
    const wasLost = !first && !!newest && (newest.lost || newest.broken);
    const nowLost = v.lost || v.broken;
    const hasAnswer = !!(v.say || v.points.length || v.code || keptAnswers.length);
    if (!first && !wasLost && v.lost && hasAnswer)
      note("Connection lost. This answer stays here. New ones wait until you are back online.", "bad");
    else if (wasLost && !nowLost) note(v.state === "paused" ? "Back online. Still paused." : "Back online. Recall is listening again.", "ok", 3000);
    newest = v;
    if (v.id) {
      const old = keptAnswers.findIndex((k) => k.id === v.id);
      keptAnswers = old < 0 ? [...keptAnswers, v] : keptAnswers.with(old, v);
    }
    drawNet();
    drawPass();
    drawAsk();
    drawRow();
    drawFold();
    if (changed !== was || first) {
      was = changed;
      drawBody();
    } else {
      // Only the clock changed: it is drawn without disturbing reading or scrolling.
      const clk = body.querySelector(".status .clk");
      if (clk) clk.textContent = v.clock;
    }
  };

  function startCall(): void {
    if (phase === "starting" || live()) return;
    if (saidNow) shut();
    phase = "starting";
    drawAll();
    send({ start: true });
  }

  // The window is never larger than what can be seen, so nothing under it is blocked.
  new ResizeObserver(() => tall(Math.ceil(wrap.offsetHeight), Math.ceil(wrap.offsetWidth))).observe(wrap);

  on((m: ToDesk) => {
    if ("desk" in m) {
      const before = desk?.pass;
      if (before && (m.desk.pass.leftSeconds ?? 0) > (before.leftSeconds ?? 0) + 60) {
        passAdded = true;
        note("Pass added. Your new hours show here.", "ok", 4000);
      }
      desk = m.desk;
      dark = m.dark;
      at = { ...m.place, solid: Math.max(40, m.place.solid) };
      nextField = m.field;
      nextSpeed = m.speed;
      card.classList.toggle("sized", m.sized);
      if (!wrap.isConnected) {
        document.body.append(wrap);
        send({ list: "cvs" });
      }
      paint();
      drawAll();
      if (open === "pass" || open === "buy") unfold(open);
    } else if ("view" in m) {
      if (m.sized !== undefined) card.classList.toggle("sized", m.sized);
      othersNow = m.others;
      drawView(m.view);
      if (open === "more") unfold("more");
    } else if ("phase" in m) {
      phase = m.phase;
      if (m.phase === "ready") newest = null;
      drawAll();
    } else if ("ended" in m) {
      phase = "ended";
      // A new call keeps the job and the CV, never the company.
      saved = { ...saved, company: "" };
      draft = { ...draft, company: "" };
      justSaved = false;
      endedCall = m.ended;
      newest = null;
      othersNow = undefined;
      question(null);
      if (small) setSmall(false);
      drawAll();
    } else if ("said" in m) {
      if (phase === "starting") phase = "ready";
      question(null);
      drawAll();
      say(m.said);
    } else if ("ask" in m) {
      if (m.ask === "end" || othersNow) question(m.ask);
    } else if ("clear" in m) wrap.style.visibility = m.clear ? "hidden" : "visible";
    else if ("cvs" in m) {
      cvs = m.cvs;
      if (open === "details") unfold("details");
      else drawBody();
    } else if ("brief" in m) {
      const { id, brief, failed } = m.brief;
      briefs.set(id, brief ?? { failed: failed ?? "This CV could not be read." });
      if (brief && draft.cvId === id) fillFrom(brief);
      if (open === "details") unfold("details");
    } else if ("uploaded" in m) {
      uploading = false;
      uploadSaid = "";
      cvs = null;
      pickCv(m.uploaded.id);
    } else if ("past" in m) {
      past = m.past;
      pastSaid = "";
      const seen = new Set(pastList.map((c) => c.id));
      pastList = [...pastList, ...m.past.items.filter((c) => !seen.has(c.id))];
      if (!openId && pastList[0]) openPast(pastList[0].id);
      else if (open === "calls") unfold("calls");
    } else if ("pastCall" in m) {
      if (m.pastCall.id !== openId) return;
      openCall = m.pastCall;
      callTab = callTab ?? "how";
      if (open === "calls") unfold("calls");
    } else if ("pastFailed" in m) {
      pastSaid = m.pastFailed;
      if (open === "calls") unfold("calls");
    } else if ("deleted" in m) {
      pastList = pastList.filter((c) => c.id !== m.deleted);
      if (past) past = { ...past, total: Math.max(0, past.total - 1) };
      openId = null;
      openCall = null;
      deleting = false;
      note("Call deleted", "ok", 2400);
      if (pastList[0]) openPast(pastList[0].id);
      else if (open === "calls") unfold("calls");
    } else if ("uploadFailed" in m) {
      uploading = false;
      uploadSaid = m.uploadFailed;
      if (open === "details") unfold("details");
    }
  });
})();
