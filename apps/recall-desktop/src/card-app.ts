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
 * call it shows what Recall answered and never what was said. Panels open in a window of their own beside the card, so they never
 * cover an answer. Action buttons are icons; their names show when pointed at and are read out.
 */
(() => {
  const NO_DETAILS: Details = {
    name: "",
    cvId: null,
    summary: "",
    field: "",
    role: "",
    company: "",
    job: "",
    topics: [],
    more: "",
  };
  const { send: post, tall, panel, on } = (window as unknown as { recallCardApp: CardBridge }).recallCardApp;
  const send = (m: FromDesk) => post(m);

  const LIGHT =
    "--bg:#fff;--bgrgb:255 255 255;--ink:#111118;--onink:#fff;--sub:#45475a;--line:#dedee6;--line2:#ececf1;--soft:#f1f1f5;--hover:#f4f4f7;--field:#f7f7f9;--muted:#2f3142;--faint:#6b6d7e;--strong:#000;--say:#2b2c3b;--ok:#157a45;--oksoft:#e3f6ea;--okline:#9fd8b5;--logo:#21128e;--lost:#b3261e;--iamb:#ad5700;--iblue:#1d5fd0;--iteal:#0b7a75;--barline:#d6ccff;--askbg:#1d1836;--askline:#1d1836;--used:#c9cad6;--bad:#c0241b;--acc:#5a31f4;--tint:#efebfe;--onacc:#fff;--warn:#8a4a00;--glow:0 2px 11px rgb(20 20 40 / 20%)";
  const DARK =
    "--bg:#26272d;--bgrgb:38 39 45;--ink:#f1f1f4;--onink:#1e1f24;--sub:#cfd0da;--line:#44454e;--line2:#3a3b43;--soft:#34353d;--hover:#30313a;--field:#2e2f36;--muted:#e0e1e8;--faint:#a8a9b6;--strong:#fff;--say:#e6e6ec;--ok:#6ad8a2;--oksoft:#173a27;--okline:#2f6e4c;--logo:#d3c8ff;--lost:#ff9b8f;--iamb:#ffc76b;--iblue:#8ab8ff;--iteal:#6fdcd0;--barline:#4d4572;--askbg:#17141f;--askline:#4d4572;--used:#565865;--bad:#c9372c;--acc:#9c85ff;--tint:#35304f;--onacc:#1e1f24;--warn:#ffc76b;--glow:0 0 0 1px rgb(156 133 255 / 14%),0 0 10px rgb(124 92 255 / 16%),0 2px 11px rgb(0 0 0 / 34%),inset 0 1px 0 rgb(255 255 255 / 6%)";
  const CSS = `
@font-face{font-family:"Schibsted Grotesk";src:url(schibsted-grotesk.woff2) format("woff2");font-weight:400 700;font-display:swap}
*{box-sizing:border-box}
html,body{margin:0;background:transparent;overflow:hidden}
body{padding:12px;font:400 14px/normal "Schibsted Grotesk",system-ui,-apple-system,"Segoe UI",sans-serif}
[hidden]{display:none!important}
.wrap{display:flex;flex-direction:column;gap:10px;width:860px;color:var(--ink)}
.wrap.small{width:auto;display:inline-flex}
.c{--a:1;position:relative;display:flex;flex-direction:column;background:rgb(var(--bgrgb) / var(--a));border:1px solid var(--line);border-radius:18px;box-shadow:var(--glow);overflow:hidden}
.wrap.sized{width:calc(100vw - 24px)}.c.sized{height:calc(100vh - 24px)}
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
.win{position:absolute;top:14px;left:14px;z-index:3;display:flex;gap:8px}
.win button{width:28px;height:28px;display:flex;align-items:center;justify-content:center;border:1px solid var(--line);border-radius:50%;background:var(--soft);color:var(--ink)}
.win button:hover{background:var(--tint);border-color:var(--acc)}.win svg{width:14px;height:14px;stroke-width:2.2}
.ib.lg{width:40px;height:40px;margin:-3px 0}.ib.lg svg{width:23px;height:23px}
.count{gap:2px}.count p{margin:0;font-size:15px;font-weight:600}.count div{display:flex;align-items:center;justify-content:center;width:150px;height:132px}
.count div span{font-size:104px;font-weight:700;line-height:1;letter-spacing:-.04em;font-variant-numeric:tabular-nums;color:var(--acc);animation:beat 1s cubic-bezier(.2,.7,.2,1) backwards}
.count footer{display:flex;align-items:center;gap:12px;font-size:13px;color:var(--sub)}
@keyframes beat{0%{opacity:0;transform:scale(.7)}14%{opacity:1;transform:scale(1.16)}30%{transform:scale(1)}44%{transform:scale(1.09)}62%,100%{transform:scale(1)}}
.rev{height:346px;display:flex;min-height:0;outline:none}.c.sized .rev{height:auto;flex:1}
.rev .cl{width:250px}.rev .clh b{display:block;padding:3px 0 6px 72px}.rev .cr{padding:12px 14px 0 20px}.rev .crh{gap:6px}.rev .crh>div{flex:1;min-width:0}.rev .crh h3{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rev.one .crh{padding-left:68px}.rev .bin{color:var(--lost)}.rev .crb{margin:0 -14px 0 -20px;padding:14px 20px}.rev .nocalls{padding:64px 40px 0}
.go2{display:flex;align-items:center;gap:7px;height:34px;flex:none;margin:0 2px;padding:0 15px 0 12px;border-radius:999px;background:var(--acc);color:var(--onacc);font-size:13px;font-weight:600;white-space:nowrap}
.soon{animation:soon 1ms .12s backwards}@keyframes soon{from{opacity:0}}.soon .cols{margin-top:16px}.soon .cols>div{display:flex;flex-direction:column;gap:12px}
.top{position:relative;padding:16px 20px 0;height:280px;display:flex;flex-direction:column}
.c.sized .top{height:auto;flex:1;min-height:0}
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
.body{flex:1;min-height:0;overflow:auto;overflow-wrap:anywhere;overscroll-behavior:contain;padding-bottom:10px}.body:has(.center){padding-bottom:0}
.center{height:100%;min-height:264px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.ready{gap:7px;padding:0 60px}
.ready h2{margin:0;font-size:17px;font-weight:600}
.ready p{margin:0;max-width:456px;font-size:13px;line-height:1.5;color:var(--sub)}
.start{display:flex;align-items:center;gap:8px;height:38px;padding:0 17px;margin-top:5px;border-radius:999px;background:var(--acc);color:var(--onacc);font-size:13px;font-weight:600}
.start svg{width:14px;height:14px}
.small-note{font-size:11.5px;line-height:1.4;color:var(--sub);max-width:520px}
.pill{display:flex;align-items:center;gap:10px;height:42px;padding:0 18px;border:1px solid var(--line);border-radius:999px;background:var(--soft);font-size:14px;font-weight:500}
.wv{display:inline-flex;align-items:center;gap:2px;flex:none;height:14px}
.wv i{width:3px;height:100%;border-radius:2px;background:currentColor;transform:scaleY(.22);animation:wv 1s ease-in-out infinite alternate}
.heard .wv i{animation:none;transform:scaleY(var(--up,.2));transition:transform .11s ease-out}.wv i:nth-child(1){--up:var(--u1,.2)}.wv i:nth-child(2){--up:var(--u2,.2)}.wv i:nth-child(3){--up:var(--u3,.2)}.wv i:nth-child(4){--up:var(--u4,.2)}.wv i:nth-child(5){--up:var(--u5,.2)}.wv i:nth-child(6){--up:var(--u6,.2)}.wv i:nth-child(7){--up:var(--u7,.2)}.wv i:nth-child(8){--up:var(--u8,.2)}.wv i:nth-child(9){--up:var(--u9,.2)}
.wv.still i{animation-play-state:paused}
.wv i:nth-child(2n){animation-duration:.7s;animation-delay:-.3s}.wv i:nth-child(3n){animation-duration:.85s;animation-delay:-.6s}.wv i:nth-child(5n){animation-duration:.6s;animation-delay:-.15s}
@keyframes wv{from{transform:scaleY(.22)}to{transform:scaleY(1)}}
.status{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--sub);margin:-2px 0 8px;min-height:28px;padding:0 330px 0 68px}
.status .nm{font-weight:600}
.status .clk{font-variant-numeric:tabular-nums}
.status .ib{width:28px;height:28px}
.q{margin:0 0 8px;font-size:13px;color:var(--sub)}
.say{margin:0 0 10px;font-size:18px;line-height:1.5;color:var(--say)}.say b,li b{color:var(--strong);font-weight:650}
ul{margin:0 0 10px;padding-left:20px;font-size:15px;line-height:1.5}li{color:var(--ink)}
pre{margin:0 0 8px;padding:10px 12px;border-radius:10px;background:var(--field);border:1px solid var(--line2);font:12.5px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ink);overflow:auto;white-space:pre}
.qline{display:flex;align-items:flex-start;gap:12px;margin:0 0 8px}.qline .q{flex:1;min-width:0;margin:0}
.from{display:flex;align-items:center;gap:5px;flex:none;height:22px;margin:-3px 0 -3px auto;padding:0 9px;border:1px solid var(--iamb);border-radius:999px;color:var(--iamb);font-size:12px;font-weight:600;white-space:nowrap}.from.mine{border-color:var(--okline);color:var(--ok)}.from svg{width:13px;height:13px}
.langs{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 6px}.langs .chip{height:28px}.langs .chip[aria-pressed=true]{background:var(--ink);color:var(--onink);border-color:var(--ink)}
.wait{display:block;height:14px;margin:4px 0 10px;border-radius:6px;background:var(--line);animation:sk 1.2s ease-in-out infinite alternate}
.wait:nth-of-type(2){width:90%}.wait:nth-of-type(3){width:58%}@keyframes sk{from{opacity:.45}to{opacity:1}}
.ended{gap:10px}
.ended .ok{width:44px;height:44px;border-radius:50%;background:var(--oksoft);color:var(--ok);display:flex;align-items:center;justify-content:center}
.ended .ok svg{width:22px;height:22px;stroke-width:2.4}.ended h2{margin:0;font-size:20px;font-weight:600}.ended p{margin:0;font-size:14px;color:var(--sub)}
.two{display:flex;gap:8px;margin-top:4px}
.big{display:flex;align-items:center;gap:8px;height:44px;padding:0 20px;border-radius:999px;font-size:14px;font-weight:600}
.big.p{background:var(--acc);color:var(--onacc)}.big.s{border:1px solid var(--line);background:var(--bg);color:var(--ink)}
.notes{position:relative;height:0}
.notes>div{position:absolute;left:10px;right:10px;bottom:4px;display:flex;justify-content:center}
.note{display:flex;align-items:center;gap:8px;min-height:36px;padding:6px 14px;border:1px solid var(--okline);border-radius:12px;background:var(--bg);box-shadow:0 6px 20px rgb(0 0 0 / 14%);font-size:13px;font-weight:500;color:var(--ink);animation:note .25s ease-out}
.note.bad{border-color:var(--lost)}.note.warn{border-color:var(--iamb)}
.note svg{color:var(--ok)}.note.bad svg{color:var(--lost)}.note.warn svg{color:var(--iamb)}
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
.chip[aria-expanded] svg:last-child{color:var(--sub)}.ib[aria-expanded=true],.ib[aria-expanded=true]:hover{background:var(--bg)}.ib.bold svg,.drag svg{stroke-width:3}.drag svg{width:22px}.pass .nm{color:var(--ink)}
.row .drag{flex:1;display:flex;justify-content:center}
.row .drag button{width:64px;height:30px;border-radius:999px;color:var(--sub);cursor:grab;display:flex;align-items:center;justify-content:center;app-region:drag}
.sep{width:1px;height:22px;background:var(--line);margin:0 2px}
.endb{width:40px;height:34px;border-radius:999px;background:var(--bad);color:#fff;display:flex;align-items:center;justify-content:center}
.endb:hover{filter:brightness(1.08)}
.panels{display:block;width:max-content;color:var(--ink)}
.pop{position:relative;background:var(--bg);border:1px solid var(--line);border-radius:14px;box-shadow:var(--glow);padding:8px;color:var(--ink)}
.pop.cut{overflow:hidden auto!important;scrollbar-width:thin}
.lab{font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--sub);padding:6px 10px 4px}
.txt{margin:0;padding:4px 10px 8px;font-size:13px;line-height:1.45;color:var(--sub)}
.opt{display:flex;align-items:center;justify-content:flex-start;gap:10px;width:100%;min-height:44px;padding:6px 10px;border-radius:9px;text-align:left;font-size:14px;color:var(--ink)}
.opt:hover{background:var(--hover)}.opt[aria-selected=true]{background:var(--soft)}.drop2.wide .opt{padding:6px 8px}.sel>svg{color:var(--sub)}
.opt b{display:block;font-weight:600}.opt small{display:block;font-size:12px;color:var(--sub)}.opt .tick{margin-left:auto;color:var(--ok);font-weight:700}
.tile{width:34px;height:34px;border-radius:8px;display:flex;align-items:center;justify-content:center;flex:none;background:var(--tint);color:var(--acc)}
.sw{width:40px;height:24px;border-radius:12px;padding:2px;display:flex;flex:none;background:var(--line);justify-content:flex-start}
.sw[aria-checked=true]{background:var(--ok);justify-content:flex-end}
.sw span{width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgb(0 0 0 / 25%)}
.keys{display:grid;grid-template-columns:auto 1fr;gap:8px 12px;padding:2px 10px 8px;font-size:13px;align-items:center}
.ph{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:14px}
.ph b{font-weight:600}.ph>span{font-size:13px;color:var(--sub)}
.plan .ph.back{justify-content:flex-start}.plan .ph.back .ib{width:28px;height:28px;margin-left:-6px}
.big-h{display:flex;align-items:baseline;gap:8px;margin:8px 0 10px}.big-h strong{font-size:30px;font-weight:700;line-height:normal;font-variant-numeric:tabular-nums}.big-h span{font-size:15px;color:var(--sub)}
.pbar{height:12px;border-radius:6px;background:var(--used);overflow:hidden}.pbar span{display:block;height:100%;background:var(--ok)}
.legend{display:flex;justify-content:space-between;margin-top:8px;font-size:13px;font-weight:600}
.legend span{display:flex;align-items:center;gap:6px}.legend i{width:10px;height:10px;border-radius:3px}
.legend .l{color:var(--ok)}.legend .l i{background:var(--ok)}.legend .u{color:var(--sub)}.legend .u i{background:var(--used)}
.facts{display:flex;flex-direction:column;gap:2px;margin-top:8px;font-size:13px;color:var(--sub)}
.txt0{margin:12px 0 8px;font-size:13px;line-height:1.45;color:var(--sub)}
.big.wide{width:100%;justify-content:center;border-radius:11px}
.lab0{font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--sub);margin:12px 0 6px}
.added{display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:10px;background:var(--oksoft);color:var(--ok);font-size:13px;font-weight:600}
.det .tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;border-bottom:1px solid var(--line);margin:8px 0 14px}
.det .tab{flex:1;display:flex;align-items:center;justify-content:center;gap:7px;height:42px;padding:0 4px;font-size:13px;font-weight:600;white-space:nowrap;color:var(--sub);border-bottom:2px solid transparent;margin-bottom:-1px}
.det .tab[aria-selected=true]{color:var(--acc);border-color:var(--acc);font-weight:600}.det .tab .tk{color:var(--ok);font-weight:700}
.det .dbody{display:flex;flex-direction:column;gap:10px}
.fld{display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:500;position:relative;min-width:0}
.fld input,.fld textarea,.own input{font:inherit;font-size:14px;font-weight:400;color:var(--ink);background:var(--field);border:1px solid var(--line);border-radius:10px;padding:10px 12px;line-height:1.45;resize:none;outline:none}
.fld input{height:40px;padding:0 12px}.fld input:focus,.fld textarea:focus{border-color:var(--acc)}
.row2{display:flex;justify-content:space-between;align-items:baseline}.row2 small{font-size:12px;font-weight:400;color:var(--sub)}
.sel{display:flex;align-items:center;gap:10px;width:100%;min-height:52px;padding:7px 10px 7px 8px;border:1px solid var(--line);border-radius:10px;background:var(--field);text-align:left;font-size:14px}
.sel.one{min-height:40px;height:40px;gap:8px;padding:0 10px 0 6px}.sel.one .sw2{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sel[aria-disabled=true]{opacity:1;cursor:default}
.sel .sw2{flex:1;min-width:0;font-weight:500}.sel .sw2 b{display:block;font-weight:500}.sel .sw2 small{display:block;font-size:12px;color:var(--sub);font-weight:400}
.tile.sm{width:28px;height:28px}
.drop2{position:absolute;left:0;right:0;top:calc(100% + 6px);z-index:5;background:var(--bg);border:1px solid var(--line);border-radius:12px;box-shadow:0 12px 32px rgb(0 0 0 / 22%);padding:6px}
.drop2.wide{left:0;right:0;top:calc(100% + 6px)}.drop2 .g2{display:grid;grid-template-columns:1fr 1fr;gap:2px}.drop2 .opt b{font-weight:500}
.drop2 .fullup{margin-top:4px;padding:10px;border-radius:9px;background:var(--soft);font-size:13px;line-height:1.4}.drop2 .fullup .big{height:36px;margin-top:8px;padding:0 14px;border-radius:9px;background:var(--ink);color:var(--onink);font-size:13px}
.drop2 .dh{display:flex;justify-content:space-between;padding:4px 10px;font-size:12px;font-weight:600;color:var(--sub)}
.drop2 .opt small{display:block;font-size:12px;color:var(--sub)}.drop2 .up{color:var(--acc);font-weight:600}
.own{display:flex;gap:6px;padding:8px 4px 4px;margin-top:6px;border-top:1px solid var(--line2)}.own input{flex:1;min-width:0;height:40px;padding:0 12px}.own .big{height:40px;padding:0 16px;border:0;border-radius:10px;background:var(--ink);color:var(--onink)}
.two2{position:relative;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.reads{display:flex;flex-direction:column;gap:11px;height:122px;padding:14px 12px;border:1px solid var(--line);border-radius:10px;background:var(--field)}.sk{height:12px;border-radius:6px;background:var(--line);animation:sk 1.2s ease-in-out infinite alternate}
@keyframes sk{from{opacity:.45}to{opacity:1}}
.fail{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:9px;background:var(--soft);font-size:13px;font-weight:400;line-height:1.4}
.dh.mid{align-items:center;padding:0 4px 2px 10px!important}.lnk.plain{height:32px;padding:0 6px;text-decoration:none}
.tchip[aria-disabled=true]{opacity:1;cursor:default}
.lnk{color:var(--acc);font-weight:600;font-size:13px;white-space:nowrap}
.bad0{margin:0;font-size:13px;color:var(--bad)}
.fh{font-size:13px;font-weight:500}.fs{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px;color:var(--sub);margin-top:-8px}.fs svg{width:14px;height:14px}
.chips{display:flex;flex-wrap:wrap;gap:7px}
.tchip{height:34px;padding:0 13px;border:1px solid var(--line);border-radius:999px;font-size:13px;font-weight:500;color:var(--ink);background:var(--bg)}
.tchip.sk{height:34px;border:0;border-radius:999px;background:var(--line)}.need{font-weight:500}
.tchip[aria-pressed=true]{border-color:var(--acc);color:var(--acc);background:var(--tint)}
.acts{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}.acts .big{width:110px;justify-content:center;border-radius:11px}.acts .big.s{background:transparent}.acts .big.k{width:150px;background:var(--ink);color:var(--onink)}
.foot{margin:8px 0 0;line-height:1.45;font-size:13px;color:var(--sub)}
.calls .cl{width:272px;flex:none;background:var(--field);border-right:1px solid var(--line);display:flex;flex-direction:column;min-height:0}
.clh{padding:14px 16px 10px}.clh b{font-size:15px;font-weight:600}.clh p{margin:3px 0 0;font-size:12px;color:var(--sub);line-height:1.4}
.cll{flex:1;min-height:0;overflow:auto;padding:0 8px 8px}
.ci{display:flex;gap:8px;width:100%;padding:10px;border-radius:10px;text-align:left;align-items:flex-start}
.ci:hover{background:var(--hover)}.ci[aria-current=true]{background:var(--tint)}
.cit{flex:1;min-width:0}.cit b{display:block;font-size:13px;font-weight:600}.cit b{line-height:1.35}.cit small{display:block;font-size:12px;color:var(--sub);margin-top:3px;line-height:1.35}
.ciw{display:flex;flex-direction:column;align-items:flex-end;font-size:12px;line-height:1.45;color:var(--sub);white-space:nowrap}.ciw small{font-size:inherit}
.pad{padding:8px}
.calls .cr{flex:1;min-width:0;display:flex;flex-direction:column;padding:14px 20px 0;min-height:0}
.crh{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}.crh h3{margin:0;font-size:16px;font-weight:600}.crh p{margin:3px 0 0;font-size:13px;color:var(--sub)}
.cr .tabs{display:flex;gap:20px;border-bottom:1px solid var(--line);margin:8px 0 0}.cr .tab{display:flex;align-items:center;gap:7px;height:40px;font-size:13px;font-weight:600;color:var(--sub);border-bottom:2px solid transparent;margin-bottom:-1px}
.cr .tab[aria-selected=true]{color:var(--acc);border-color:var(--acc);font-weight:600}
.crb{flex:1;min-height:0;overflow:auto;margin:0 -20px;padding:16px 20px;scrollbar-width:thin}.cll{scrollbar-width:thin}
.hl{margin:0 0 14px;font-size:17px;font-weight:600;line-height:1.4}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:20px}
.st{font-size:13px;font-weight:600;color:var(--sub);margin:0 0 8px}.cols+.st{margin:8px 0 2px}.pt{display:block;font-size:14px;font-weight:600;line-height:1.45}.pd{margin:0 0 10px;font-size:13px;color:var(--sub);line-height:1.45}
.qa{border-top:1px solid var(--line2);padding:10px 0}.qa b{display:block;font-size:14px;font-weight:500;line-height:1.45}.qa p{margin:0;font-size:13px;line-height:1.45;color:var(--sub)}
.bub{margin:0 60px 12px 0;padding:10px 12px;border-radius:12px;background:var(--field)}.bub small{display:block;font-size:12px;font-weight:600;color:var(--sub);margin-bottom:2px}.bub p{margin:0;font-size:14px;line-height:1.5}
.bub.me{margin:0 0 12px 60px;background:var(--soft)}.bub.rc{margin-right:0;background:var(--tint)}.bub.rc small{color:var(--acc)}
.delask{display:flex;align-items:center;gap:8px;margin:10px 0 0;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--soft);font-size:13px;line-height:1.4}.delask span{flex:1}.delask b{display:block;font-weight:600}
.delask .big{height:36px;padding:0 12px;border-radius:9px;font-size:13px;white-space:nowrap}.delask .big.e{background:var(--bad);color:#fff}
.nocalls{display:flex;flex-direction:column;align-items:center;gap:8px;width:100%;padding:44px 40px;text-align:center}.nocalls .tile{width:44px;height:44px}.nocalls .tile svg{width:22px;height:22px}.nocalls b{margin-top:4px;font-size:16px;font-weight:600}.nocalls p{margin:0;max-width:380px;font-size:14px;line-height:1.5;color:var(--sub)}.nocalls .done{font-size:13px;font-weight:600;color:var(--ok)}
.said{display:flex;flex-direction:column;gap:6px;padding:12px 14px}
.said h3{margin:0;font-size:15px;font-weight:600}.said p{margin:0;font-size:13px;line-height:1.45;color:var(--sub)}
.said .two{justify-content:flex-end}.said .big{height:38px;font-size:13px;padding:0 16px}
.a{width:420px;padding:16px 20px 18px}.a h2{margin:0 0 6px;font-size:16px;font-weight:650}.a p{margin:0 0 12px;color:var(--sub);font-size:14px}
.a .two{justify-content:flex-end}.a .big{height:40px;border-radius:11px}.a.three{width:470px}.a.three .two{display:grid;grid-template-columns:repeat(3,1fr)}.a.three .big{justify-content:center;padding:0 10px}.a .big.e{background:var(--bad);color:#fff}
.fold{display:flex;align-items:center;gap:8px;height:52px;padding:0 8px;background:rgb(var(--bgrgb) / var(--a));border:1px solid var(--line);border-radius:999px;box-shadow:var(--glow);app-region:drag}
.fold button{app-region:no-drag}
/* Only the card itself moves the window. The computer reads these in page order, so a part inside it that also did would cover the buttons before it. The setting is inherited, so it is taken off inside. */
.c{app-region:drag;user-select:none}.c>*{app-region:initial}.c :is(button,input,pre,a,.ask),.z{app-region:no-drag}.c .drag button{app-region:drag}.c pre{user-select:text}
.wrap.wheel :is(.body,.crb,.cll),.wrap.held :is(.c,.fold){app-region:no-drag}
.fold .nm{font-size:13px;font-weight:600}.fold .clk{font-size:13px;color:var(--sub);font-variant-numeric:tabular-nums;margin-right:6px}
.fold .again{background:var(--bad);color:#fff}.fold .again:hover{background:var(--bad)}.fold .pass{height:34px;padding:0 11px;font-variant-numeric:normal}.fold .logo{height:26px}.fold .pass .bar{width:56px;height:8px;border-radius:4px}
.z{position:absolute;right:0;bottom:0;width:18px;height:18px;cursor:nwse-resize;touch-action:none}
.z::after{content:"";position:absolute;right:5px;bottom:5px;width:8px;height:8px;border:solid var(--faint);border-width:0 2px 2px 0;border-radius:0 0 4px}
@media(prefers-reduced-motion:reduce){.wv i,.heard .wv i{animation:none;transform:scaleY(.6);transition:none}.wait,.note,.sk,.count div span{animation:none}}`;

  /** The same key has another name on a Mac. */
  const ALT = /mac/i.test(navigator.platform) ? "Option" : "Alt";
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
    close: "M6 6l12 12M18 6 6 18",
    stop: "M6 6h12v12H6z",
    help: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M9.3 9.2a2.8 2.8 0 0 1 5.4.9c0 1.9-2.7 2.4-2.7 4M12 17.2h.01",
    open: "M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3",
    page: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5",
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
    end: "M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.8.7a2 2 0 0 1 1.7 2z",
    wifi: "M2 8.8a15 15 0 0 1 20 0M5 12.6a10.500 10.500 0 0 1 14 0M8.500 16.300a5.500 5.500 0 0 1 7 0M12 20h.01",
    nowifi:
      "M2 2l20 20M5 12.600a10.500 10.500 0 0 1 5-2.400M14.500 10.400A10.500 10.500 0 0 1 19 12.600M2 8.800a15 15 0 0 1 4.500-2.900M10.500 5.100A15 15 0 0 1 22 8.800M8.500 16.300a5.500 5.500 0 0 1 7 0M12 20h.01",
    again: "M21 12a9 9 0 1 1-2.6-6.4L21 8M21 3v5h-5",
    tick: "M20 6 9 17l-5-5",
    out: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
    focus: "M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10M12 12h.01",
    upload: "M12 15V3M7 8l5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4",
    bin: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
    chart: "M4 20V11M10 20V4M16 20v-7M2 20h20",
    talk: "M4 5h16v11H9l-5 4z",
    ai: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16v4M17 18h4",
    front: "M3 5h18v14H3zM3 9h18M6 7h.01M9 7h.01",
    back: "M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01",
    full: "M12 3 3 8l9 5 9-5zM3 12l9 5 9-5M3 16l9 5 9-5",
    cloud: "M17.5 19a4.5 4.5 0 0 0 .5-9 7 7 0 0 0-13.4 2A3.5 3.5 0 0 0 6 19z",
    data: "M4 20V11M10 20V4M16 20v-7M2 20h20",
    mobile: "M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2",
    design: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
    warn: "M12 9v4M12 17h.01M10.300 3.900 2 18a2 2 0 0 0 1.700 3h16.600a2 2 0 0 0 1.700-3L13.700 3.900a2 2 0 0 0-3.400 0z",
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
  type Phase = "ready" | "count" | "starting" | "call" | "ended";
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
  /**
   * Between calls, how a call went takes the answer's place inside the card: one call, or with the list of past calls
   * beside it. During a call past calls open beside the card instead, so they never cover an answer.
   */
  let review: "one" | "list" | null = null;
  /** What the countdown shows now: 3, 2 or 1. */
  let count = 3;
  /** The call details: what Save kept, and what the form holds until Save or Cancel. */
  let saved: Details = { ...NO_DETAILS };
  let draft: Details = { ...NO_DETAILS };
  let justSaved = false;
  let step: 1 | 2 | 3 = 1;
  let cvs: SavedCv[] | null = null;
  const briefs = new Map<string, CvBrief | { failed: string } | "reading">();
  let cvsOpen = false;
  let fieldsOpen = false;
  /** The field list shows every field, and not only what fits the CV and past calls. */
  let allFields = false;
  let rolesOpen = false;
  /** Last time's details have arrived, or could not be read. */
  let lastSeen = false;
  let cvsFailed = false;
  /** Start was pressed with something missing: the form says what, and its button saves and starts. */
  let needing = false;
  /** Start was pressed while the CVs or the CV's summary were still on their way. */
  let startSoon = false;
  /** Topics from the CV and the job together, by both. */
  const jobTopics = new Map<string, string[] | "reading" | null>();
  let uploading = false;
  let uploadSaid = "";
  /** New hours came in after the pass page was opened. */
  let passAdded = false;
  let open: Open = null;
  /** How tall the app says a panel may be where it stands now. */
  let most = Infinity;
  const live = () => phase === "call" && newest !== null;

  const open0 = () => window.open("about:blank", "recall-panel");
  const wrap = make("div", "wrap");
  // On Windows a part that moves the window may not pass the mouse wheel on, and a long answer has to scroll.
  wrap.classList.toggle("wheel", ALT === "Alt");
  const card = make("section", "c");
  card.setAttribute("aria-label", "Recall cue card");
  wrap.append(card);

  // The panels' own window. This page opens it once and draws into it, so a panel can never change the card.
  const beside = open0();
  const panels = make("div", "panels");
  if (beside) {
    const style = beside.document.createElement("style");
    style.textContent = `${CSS}body{width:max-content}`;
    beside.document.head.append(style);
    beside.document.documentElement.lang = "en";
    beside.document.title = "Recall panel";
    beside.document.body.append(panels);
  }

  const paint = () => {
    wrap.style.cssText = dark ? DARK : LIGHT;
    panels.style.cssText = dark ? DARK : LIGHT;
    if (beside) beside.document.documentElement.style.colorScheme = dark ? "dark" : "light";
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
  passChip.append(make("span", "nm", "Pass"), passBar, passPct, passOf);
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

  /** What a note said about one call is no longer true once that call is over. */
  const quiet = () => {
    clearTimeout(noteLater);
    noteBox.replaceChildren();
  };

  // ── The ask bar ─────────────────────────────────────────────────────────
  const startFirst = () => note("Press Start listening first. Then Recall can answer.", "warn", 3000);
  const askw = make("div", "askw");
  const ask = make("form", "ask");
  const cam = icon(
    `Take a screenshot (${ALT} S)`,
    "shot",
    () => (live() ? send({ card: "shot" }) : startFirst()),
    "cam",
  );
  const typed = make("input");
  typed.placeholder = "Ask a question";
  typed.setAttribute("aria-label", "Ask a question");
  typed.maxLength = 500;
  const altT = make("kbd", "", `${ALT} T`);
  altT.title = `Press ${ALT} T to type here from any app`;
  const help = make("button", "go");
  help.type = "submit";
  help.title = `Get an answer to what was just said (${ALT} A)`;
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
      // Drawn as always, since they work as soon as the call starts. Pressed before that, they say so.
      if (!can) b.title = "Press Start listening first";
    }
    if (can) {
      cam.title = `Take a screenshot (${ALT} S)`;
      help.title = `Get an answer to what was just said (${ALT} A)`;
      sendQ.title = "Send (Enter)";
    }
    cam.hidden = can && newest ? !newest.shots : !desk?.shots;
  };
  typed.addEventListener("input", drawAsk);
  ask.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!(e as SubmitEvent).isTrusted) return;
    if (!live()) return startFirst();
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
    if (open === "details") return unfold(null);
    // The form opens on what was saved. Whatever was typed and not saved is gone, as after Cancel.
    draft = { ...saved, topics: [...saved.topics] };
    needing = false;
    cvsOpen = fieldsOpen = allFields = rolesOpen = false;
    uploadSaid = "";
    if (cvs === null) send({ list: "cvs" });
    else if (draft.cvId) readBrief(draft.cvId);
    unfold("details");
  });
  const speedChip = make("button", "chip");
  speedChip.type = "button";
  speedChip.setAttribute("aria-expanded", "false");
  const speedLead = make("span");
  const speedName = make("span");
  speedChip.append(speedLead, speedName, picture("chev"));
  press(speedChip, () => unfold(open === "speed" ? null : "speed"));
  const readPast = () => {
    past = null;
    pastList = [];
    pastSaid = "";
    send({ pastPage: 1 });
  };
  const callsButton = icon(
    "Past calls and summaries",
    "calls",
    () => {
      if (live() || phase === "starting") {
        if (open === "calls") return unfold(null);
        readPast();
        return unfold("calls");
      }
      // Beside the call that is open, it shows and hides the list. Otherwise it opens the list and the newest call.
      if (review) return showReview(review === "list" ? "one" : "list");
      openId = null;
      openCall = null;
      callSaid = "";
      readPast();
      showReview("list");
    },
    "ib lg",
  );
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
  /** The one button that starts, stops the countdown, pauses and carries on. */
  const go = () => (live() ? send({ card: "pause" }) : phase === "count" ? stopCount() : startCall());
  const pp = icon("Start listening", "play", go, "ib lg");
  const moreButton = icon("Help and shortcuts", "help", () => unfold(open === "more" ? null : "more"), "ib lg");
  moreButton.setAttribute("aria-expanded", "false");
  const endButton = icon(`End call (${ALT} X)`, "end", () => question("end"), "endb");
  endButton.firstElementChild!.setAttribute("style", "transform:rotate(135deg)");
  const rowLogo = logo();
  row.append(rowLogo, fieldChip, speedChip, callsButton, drag, fadeChip, sep, pp, moreButton, endButton);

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
    fieldEnd.style.color = "var(--sub)";
    fieldChip.title = on
      ? "Your details for this call. Change them after the call."
      : "Interview details: resume, job and focus area";
    fieldChip.classList.toggle("locked", on);
    const paused = on && newest!.state === "paused";
    named(
      pp,
      phase === "count" ? "Cancel" : !on ? "Start listening" : paused ? `Carry on (${ALT} P)` : `Pause (${ALT} P)`,
      phase === "count" ? "stop" : on && !paused ? "pause" : "play",
    );
    pp.style.color = on && !paused ? "var(--iamb)" : "var(--ok)";
    pp.disabled = phase === "starting";
    endButton.hidden = !on;
    fadeNow.textContent = `${at.solid}%`;
    fadeChip.setAttribute("aria-label", `Opacity ${at.solid} percent`);
  };

  // ── Panels beside the card ───────────────────────────────────────────────
  const solid = make("input");
  solid.type = "range";
  solid.min = "40";
  solid.max = "100";
  solid.style.cssText = "flex:1;accent-color:var(--acc)";
  solid.setAttribute("aria-label", "Opacity");
  const solidNow = make("span");
  solidNow.style.cssText =
    "width:40px;text-align:right;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums";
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
    if (p.shots) facts.append(make("span", "", `Free screenshots: ${p.shots.left} of ${p.shots.of} left`));
    if (p.endsAt && endsOn(p.endsAt)) facts.append(make("span", "", `Ends ${endsOn(p.endsAt)}`));
    return [
      head,
      big,
      bar,
      legend,
      facts,
      make(
        "p",
        "txt0",
        p.shots?.minutes
          ? `Time counts while Recall listens. Extra screenshots use ${p.shots.minutes} ${p.shots.minutes === 1 ? "minute" : "minutes"} each.`
          : "Time counts only while Recall listens. Pause when you don't need answers.",
      ),
      ...(p.selling ? [buyButton("Buy more pass", () => unfold("buy"))] : []),
    ];
  }
  function buyPanel(): HTMLElement[] {
    const head = make("div", "ph back");
    head.append(
      icon("Back to your pass", "left", () => unfold("pass")),
      make("b", "", "Buy more pass"),
    );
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
  const COMMON = [
    "Tell me about yourself",
    "Strengths and weaknesses",
    "Teamwork",
    "Handling conflict",
    "Why this company",
  ];
  const briefOf = (d: Details) => {
    const b = d.cvId ? briefs.get(d.cvId) : undefined;
    return b && b !== "reading" && !("failed" in b) ? b : null;
  };
  const need = (text: string) => {
    const n = make("p", "bad0 need", text);
    n.setAttribute("role", "alert");
    return n;
  };
  const input = (label: string, value: string, set: (v: string) => void, hint = "", rows = 0, optional = false) => {
    const l = make("label", "fld");
    const name = make("span", "row2", label);
    if (optional) name.append(make("small", "", "Optional"));
    l.append(name);
    const box = rows ? make("textarea") : make("input");
    if (box instanceof HTMLTextAreaElement) box.rows = rows;
    box.value = value;
    box.placeholder = hint;
    box.readOnly = live();
    box.addEventListener("input", () => set(box.value));
    l.append(box);
    return l;
  };
  const when = (c: SavedCv) =>
    c.next
      ? "Used on your last call"
      : `Added ${new Date(c.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
  /** Asks for a CV's summary once. One that failed is only asked for again when the person picks that CV again. */
  const readBrief = (id: string, again = false) => {
    const b = briefs.get(id);
    if (b && !(again && b !== "reading" && "failed" in b)) return;
    briefs.set(id, "reading");
    send({ brief: id });
  };
  const ownName = () => (desk?.name && !desk.name.includes("@") ? desk.name : "");
  /** Puts in what is still empty, and never touches what the person wrote. */
  const filledFrom = (d: Details, b: CvBrief | null): Details => ({
    ...d,
    name: d.name || ownName() || b?.name || "",
    summary: d.summary || b?.summary || "",
    field: d.field && d.field !== "General" ? d.field : (b?.fields[0] ?? d.field),
    role: d.role || b?.roles[0] || "",
  });
  const pickCv = (id: string) => {
    if (id !== draft.cvId) {
      // The summary and topics belong to the CV they came from. The role stays: it is about the job.
      draft = { ...draft, cvId: id, summary: "", field: "", topics: [] };
      draft = filledFrom(draft, briefOf(draft));
    }
    readBrief(id, true);
    needing = needing && missing(draft) !== 0;
    cvsOpen = false;
    unfold("details");
  };
  /** The step that still lacks something a call cannot start without: 1 the CV, 2 the role, 0 nothing. */
  const missing = (d: Details): 0 | 1 | 2 => (!d.cvId ? 1 : !d.role.trim() ? 2 : 0);
  /**
   * What the next call starts with, without opening the form: last time's details, the CV they used or added last, and
   * the name, role, field and summary from that CV where nothing was filled in before.
   */
  const prepare = () => {
    if (!lastSeen || cvs === null || live()) return;
    if (saved.cvId && !cvs.some((c) => c.id === saved.cvId)) saved = { ...saved, cvId: null, summary: "", topics: [] };
    if (!saved.cvId) saved = { ...saved, cvId: (cvs.find((c) => c.next) ?? cvs[0])?.id ?? null };
    if (saved.cvId) readBrief(saved.cvId);
    saved = filledFrom(saved, briefOf(saved));
    send({ details: saved });
    if (phase === "ready") {
      drawRow();
      drawBody();
    }
  };
  const jobKey = (d: Details) => `${d.cvId}|${d.job.trim()}`;
  function detailsPanel(): HTMLElement[] {
    const head = make("div", "ph");
    const locked = live();
    head.append(
      make("b", "", locked ? "This meeting" : "Before your meeting"),
      make("span", "", locked ? "" : "CV and role needed"),
    );
    const tabs = make("div", "tabs");
    tabs.setAttribute("role", "tablist");
    const done = [!!draft.cvId, !!draft.role.trim(), !!(draft.topics.length || draft.more)];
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
      if (done[n - 1]) t.append(make("span", "tk", "✓"));
      press(t, () => {
        step = n;
        cvsOpen = fieldsOpen = allFields = rolesOpen = false;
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
      const cur = cvs?.find((c) => c.id === draft.cvId);
      const tile = make("span", "tile");
      tile.append(picture("page"));
      const words = make("span", "sw2");
      words.append(
        make("b", "", cur ? cur.name : "Choose your CV"),
        make("small", "", cur ? when(cur) : "Pick a saved CV or upload a new one"),
      );
      pick.append(tile, words, picture(locked ? "lock" : "chev"));
      pick.setAttribute("aria-disabled", String(locked));
      press(pick, () => {
        if (locked) return;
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
        if (cvs === null)
          list.append(
            make(
              "p",
              "txt0 pad",
              cvsFailed ? "Your CVs could not be shown. Check your connection." : "Loading your CVs…",
            ),
          );
        const choice = (id: string, name: string, about: string, on: boolean) => {
          const o = make("button", "opt");
          o.type = "button";
          o.setAttribute("role", "option");
          o.setAttribute("aria-selected", String(on));
          const t2 = make("span", "tile sm");
          t2.append(picture("page"));
          const w = make("span", "sw2");
          w.append(make("b", "", name), make("small", "", about));
          o.append(t2, w, make("span", "tick", on ? "✓" : ""));
          press(o, () => pickCv(id));
          list.append(o);
        };
        for (const c of cvs ?? []) choice(c.id, c.name, when(c), c.id === draft.cvId);
        const full = (cvs?.length ?? 0) >= 5;
        /** All five places are taken: a new CV goes in place of the one added first, and the list says so. */
        const oldest = full ? cvs!.reduce((a, c) => (c.createdAt < a.createdAt ? c : a)) : null;
        const file = make("input");
        file.type = "file";
        file.accept =
          ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        file.hidden = true;
        file.addEventListener("change", () => {
          picking = false;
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
            send({ upload: { name: f.name, data, ...(oldest && { replaces: oldest.id }) } });
            unfold("details");
          };
          r.readAsDataURL(f);
        });
        const up = make("button", full ? "big" : "opt up");
        up.type = "button";
        up.disabled = uploading;
        file.addEventListener("cancel", () => (picking = false));
        press(up, () => {
          picking = true;
          file.click();
        });
        if (oldest) {
          up.textContent = uploading ? "Uploading…" : "Replace the oldest";
          const box = make("div", "fullup", `All 5 places are used. A new CV replaces the oldest, ${oldest.name}.`);
          box.append(up);
          list.append(box, file);
        } else {
          const t3 = make("span", "tile sm");
          t3.append(picture("upload"));
          up.append(t3, uploading ? "Uploading…" : "Upload a new CV");
          list.append(up, file);
        }
        lab.append(list);
      }
      if (needing && !draft.cvId && !uploadSaid) body.append(need("Add your CV to start. Every answer comes from it."));
      body.append(lab);
      if (uploadSaid) body.append(make("p", "bad0", uploadSaid));
      const state = draft.cvId ? briefs.get(draft.cvId) : undefined;
      const sumLab = make("div", "fld");
      const sh = make("span", "row2");
      const locks = live();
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
      ta.readOnly = locks;
      ta.setAttribute("aria-label", "Summary of your CV");
      ta.addEventListener("input", () => (draft.summary = ta.value));
      if (state === "reading") {
        const wait = make("div", "reads");
        wait.setAttribute("aria-hidden", "true");
        for (const width of ["92%", "78%", "85%", "54%"]) {
          const l = make("i", "sk");
          l.style.width = width;
          wait.append(l);
        }
        sumLab.append(wait);
      } else sumLab.append(ta);
      body.append(sumLab);
    } else if (step === 2) {
      const two = make("div", "two2");
      const fl = make("div", "fld");
      const fh = make("span", "row2");
      fh.append("Field of work");
      if (b?.fields.includes(draft.field))
        fh.append(
          make("small", "", /past call$/.test(b.why?.[draft.field] ?? "") ? "From a past call" : "From your CV"),
        );
      fl.append(fh);
      const fp = make("button", "sel one");
      fp.type = "button";
      fp.setAttribute("aria-expanded", String(fieldsOpen));
      const ft = make("span", "tile sm");
      const fieldName = draft.field || "General";
      ft.append(picture(FIELD_PICTURES[fieldName] ?? "bag"));
      fp.append(ft, make("span", "sw2", fieldName), picture(locked ? "lock" : "chev"));
      fp.setAttribute("aria-disabled", String(locked));
      press(fp, () => {
        if (locked) return;
        allFields = rolesOpen = false;
        fieldsOpen = !fieldsOpen;
        unfold("details");
      });
      fl.append(fp);
      let list: HTMLElement | null = null;
      if (fieldsOpen) {
        list = make("div", "drop2 wide");
        list.setAttribute("role", "listbox");
        list.setAttribute("aria-label", "Field of work");
        const fits = b?.fields ?? [];
        const option = (f: string, why = "") => {
          const o = make("button", "opt");
          o.type = "button";
          o.setAttribute("role", "option");
          o.setAttribute("aria-selected", String(f === fieldName));
          const t2 = make("span", "tile sm");
          t2.append(picture(FIELD_PICTURES[f] ?? "bag"));
          const w = make("span", "sw2");
          w.append(make("b", "", f));
          if (why) w.append(make("small", "", why));
          o.append(t2, w, make("span", "tick", f === fieldName ? "✓" : ""));
          press(o, () => {
            draft.field = f;
            fieldsOpen = false;
            unfold("details");
          });
          return o;
        };
        if (fits.length) {
          const top = make("div", "dh mid");
          const more = make("button", "lnk plain", allFields ? "From my CV" : "Other fields");
          more.type = "button";
          more.setAttribute("aria-expanded", String(allFields));
          press(more, () => {
            allFields = !allFields;
            unfold("details");
          });
          top.append(make("span", "", allFields ? "All fields" : "From your CV and past roles"), more);
          list.append(top);
        }
        if (fits.length && !allFields) list.append(...fits.map((f) => option(f, b?.why?.[f] ?? "Fits your CV")));
        else {
          const grid = make("div", "g2");
          grid.append(...(desk?.fields.length ? desk.fields : ["General"]).map((f) => option(f)));
          list.append(grid);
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
      }
      const role = input("Role", draft.role, (v) => (draft.role = v), "Senior Backend Engineer");
      const roleBox = role.querySelector("input")!;
      const offers = b?.roles ?? [];
      // Roles from the CV and past calls, offered while the box is in use and hidden as soon as they type their own.
      roleBox.addEventListener("pointerdown", () => {
        if (locked || rolesOpen || !offers.some((r) => r !== draft.role)) return;
        fieldsOpen = false;
        rolesOpen = true;
        unfold("details");
        panels.querySelector<HTMLInputElement>(".two2 input")?.focus();
      });
      roleBox.addEventListener("input", () => {
        rolesOpen = false;
        role.querySelector(".need")?.remove();
        panels.querySelector(".roles")?.remove();
      });
      if (rolesOpen && offers.length) {
        list = make("div", "drop2 wide roles");
        list.setAttribute("role", "listbox");
        list.setAttribute("aria-label", "Roles from your CV and past calls");
        const top = make("div", "dh");
        top.append(make("span", "", "From your CV and past calls"));
        list.append(top);
        for (const r of offers) {
          const o = make("button", "opt");
          o.type = "button";
          o.setAttribute("role", "option");
          o.append(make("b", "", r));
          press(o, () => {
            draft.role = r;
            rolesOpen = false;
            unfold("details");
          });
          list.append(o);
        }
      }
      two.append(fl, role);
      if (needing && !draft.role.trim()) role.append(need("Add the role to start"));
      if (list) two.append(list);
      body.append(
        two,
        input("Company", draft.company, (v) => (draft.company = v), "Harbour Pay", 0, true),
        input(
          "Job responsibilities and description",
          draft.job,
          (v) => (draft.job = v),
          "Paste or type what the job involves: duties, requirements and tools",
          5,
          true,
        ),
      );
    } else {
      const job = draft.job.trim();
      const key = jobKey(draft);
      if (job && draft.cvId && !locked && !jobTopics.has(key)) {
        jobTopics.set(key, "reading");
        send({ topics: { key, id: draft.cvId, job } });
      }
      const both = job ? jobTopics.get(key) : undefined;
      const reading = both === "reading";
      const list = Array.isArray(both) && both.length ? both : (b?.topics ?? []);
      const topics = [...new Set([...(list.length ? list : COMMON), ...draft.topics])];
      const withJob = Array.isArray(both) && both.length > 0;
      body.append(
        make(
          "div",
          "fh",
          withJob
            ? "Topics from your CV and the job"
            : list.length
              ? "Topics from your CV"
              : "What may they ask about?",
        ),
      );
      const sub = make("div", "fs");
      if (reading) sub.append("Reading the job description…");
      else if (list.length) {
        sub.append(
          picture("page"),
          `Found in ${cvName(draft) || "your CV"}${withJob ? " and the job description" : ""}. Tap the ones they may ask about`,
        );
      } else {
        sub.append("Common topics for any interview. ");
        const add = make("button", "lnk", "Add your CV");
        add.type = "button";
        press(add, () => {
          if (locked) return;
          step = 1;
          cvsOpen = true;
          unfold("details");
        });
        sub.append(add, " to get topics from your own work");
      }
      const chips = make("div", "chips");
      if (reading) {
        for (const w of [128, 156, 104, 140, 168, 116]) {
          const n = make("i", "tchip sk");
          n.style.width = `${w}px`;
          chips.append(n);
        }
      } else
        for (const t of topics) {
          const c = make("button", "tchip", t);
          c.type = "button";
          const on = draft.topics.includes(t);
          c.setAttribute("aria-pressed", String(on));
          c.setAttribute("aria-disabled", String(locked));
          press(c, () => {
            if (locked) return;
            draft.topics = on ? draft.topics.filter((x) => x !== t) : [...draft.topics, t];
            unfold("details");
          });
          chips.append(c);
        }
      body.append(
        sub,
        chips,
        input(
          "Anything else",
          draft.more,
          (v) => (draft.more = v),
          "Topics not in the list. For example: Node.js, PostgreSQL, payments",
          2,
        ),
      );
    }
    if (locked)
      return [
        head,
        tabs,
        body,
        make("p", "foot", "Shown, not changed, while the call runs. End the call to change it."),
      ];
    const actions = make("div", "acts");
    const cancel = make("button", "big s", "Cancel");
    cancel.type = "button";
    press(cancel, () => {
      draft = { ...saved, topics: [...saved.topics] };
      needing = false;
      cvsOpen = fieldsOpen = allFields = rolesOpen = false;
      uploadSaid = "";
      unfold(null);
    });
    const save = make("button", "big k", needing ? "Save and start" : "Save");
    save.type = "button";
    press(save, () => {
      const lacks = missing(draft);
      if (needing && lacks) {
        step = lacks;
        cvsOpen = lacks === 1;
        return unfold("details");
      }
      const go = needing;
      needing = false;
      keepDraft();
      unfold(null);
      if (go) startCall();
    });
    actions.append(cancel, save);
    const foot = make(
      "p",
      "foot",
      `Step ${step} of 3. Save keeps all three steps.${step === 1 ? " PDF or Word CVs, up to 3 MB." : ""}`,
    );
    return [head, tabs, body, actions, foot];
  }
  const dayOf = (iso: string) => {
    const d = new Date(iso);
    const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000);
    return days === 0
      ? "Today"
      : days === 1
        ? "Yesterday"
        : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  };
  /** The package's HELP_BASIS, copied: a value shared with the app would split the card's bundle (see talk.ts). */
  const HELP_BASIS: Record<HelpBasis, string> = {
    memory: "From your memory",
    none: "Not on your CV",
    screen: "From your screenshot",
    cv: "From your CV",
  };
  const clockOf = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  /** What just happened to a call, in place of the count, until another one is opened. */
  let callSaid = "";
  const openPast = (id: string, after = false) => {
    if (!after) callSaid = "";
    openId = id;
    openCall = null;
    deleting = false;
    send({ pastOpen: id });
    drawCalls();
  };
  /** Where past calls are shown now: inside the card between calls, beside it during one. */
  const drawCalls = () => {
    if (review) showReview(review);
    else if (open === "calls") unfold("calls");
  };
  const rev = make("section", "rev calls");
  rev.setAttribute("aria-label", "How your call went");
  rev.tabIndex = -1;
  rev.hidden = true;
  /** How a call went takes the place of the answer and the question bar. The bottom row stays as it is. */
  const showReview = (to: typeof review) => {
    const same = review !== null && to !== null;
    const from = [".cll", ".crb"].map((c) => rev.querySelector(c)?.scrollTop ?? 0);
    const showed = rev.dataset.shows;
    review = to;
    if (to && open) unfold(null);
    // Reading about an older call while it counts means they are not ready yet.
    if (to) {
      stopCount();
      quiet();
    }
    rev.hidden = !to;
    top.hidden = askw.hidden = !!to;
    callsButton.setAttribute("aria-expanded", String(to === "list"));
    if (!to) return rev.replaceChildren();
    rev.classList.toggle("one", to === "one");
    rev.replaceChildren(...callsPanel(true).filter((n) => to === "list" || !n.classList.contains("cl")));
    // Drawn again with the same call and tab, it stays where the person was reading.
    rev.dataset.shows = `${openCall?.id} ${callTab}`;
    if (same) {
      const [list, text] = [".cll", ".crb"].map((c) => rev.querySelector(c));
      if (list) list.scrollTop = from[0]!;
      if (text && rev.dataset.shows === showed) text.scrollTop = from[1]!;
    }
  };
  /** Back to the card, ready for a new call. */
  const closeReview = () => {
    showReview(null);
    if (phase === "ended") phase = "ready";
    drawAll();
  };
  const reviewButtons = () => {
    const again = make("button", "go2");
    again.type = "button";
    again.append(picture("play"), "Start a new call");
    press(again, startCall);
    const close = make("button", "chip", "Close review");
    close.type = "button";
    close.title = "Back to the card, ready for a new call";
    press(close, closeReview);
    return [again, close];
  };
  function callsPanel(inCard = false): HTMLElement[] {
    const left = make("div", "cl");
    const top = make("div", "clh");
    top.append(make("b", "", "Past calls"));
    if (callSaid) top.append(make("p", "", callSaid));
    else if (past && past.total)
      top.append(
        make(
          "p",
          "",
          `${past.total} ${past.total === 1 ? "call" : "calls"}. Open one to see how it went and what was said.`,
        ),
      );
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
      t.append(
        make("b", "", `${c.title}${c.company ? `, ${c.company}` : ""}`),
        make("small", "", c.ended ? c.headline || "Too little was heard to say how it went" : "Not ended yet"),
      );
      const w = make("span", "ciw");
      w.append(
        make("small", "", dayOf(c.createdAt)),
        make("small", "", c.ended ? `${Math.max(1, Math.round(c.seconds / 60))} min` : ""),
      );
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
      const none = make("div", "nocalls");
      const tile = make("span", "tile");
      tile.append(picture("calls"));
      none.append(
        tile,
        make("b", "", "Past calls"),
        make("p", "", "Your calls show here once they end, with how they went and what was said."),
      );
      if (callSaid) none.append(make("p", "done", callSaid));
      if (inCard) none.append(reviewButtons()[1]!);
      return [none];
    }
    const call = openCall;
    if (inCard && !call) {
      const head = make("div", "crh");
      const failed = openId && pastSaid;
      head.append(make("div"), ...reviewButtons());
      right.append(head);
      if (failed || (pastSaid && !pastList.length)) right.append(make("p", "bad0 pad", pastSaid));
      else {
        // The shape of what is coming. A call that opens at once never shows it.
        const wait = make("div", "crb soon");
        const say = make("p", "hl", "Opening how it went…");
        say.setAttribute("role", "status");
        const cols = make("div", "cols");
        for (const side of [
          [38, 92, 74, 84],
          [38, 86, 94, 62],
        ]) {
          const c = make("div");
          for (const w of side) {
            const line = make("span", "sk");
            line.style.width = `${w}%`;
            c.append(line);
          }
          cols.append(c);
        }
        cols.setAttribute("aria-hidden", "true");
        wait.append(say, cols);
        right.append(wait);
      }
      return [left, right];
    }
    if (!openId) {
      right.append(make("p", "txt0 pad", pastList.length ? "Open a call to see how it went and what was said." : ""));
      return [left, right];
    }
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
    head.append(
      words,
      icon(
        "Delete this call",
        "bin",
        () => {
          deleting = !deleting;
          callSaid = "";
          drawCalls();
        },
        inCard ? "ib lg bin" : "ib",
      ),
      ...(inCard ? reviewButtons() : []),
    );
    right.append(head);
    if (deleting) {
      const ask = make("div", "delask");
      ask.setAttribute("role", "alertdialog");
      const words = make("span");
      words.append(make("b", "", "Delete this call?"), "The conversation, the answers and the remarks go for good.");
      const no = make("button", "big s", "Cancel");
      no.type = "button";
      press(no, () => {
        deleting = false;
        drawCalls();
      });
      const yes = make("button", "big e", "Delete call");
      yes.type = "button";
      press(yes, () => send({ pastDelete: call.id }));
      ask.append(words, no, yes);
      right.append(ask);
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
        drawCalls();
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
            row.append(
              make("b", "", q.question),
              make("p", "", `${q.note}${q.again ? " Worth practising again." : ""}`),
            );
            body.append(row);
          }
        }
        if (call.remarksBy === "rules")
          body.append(make("p", "txt0", "These remarks come from simple built-in checks, not from an AI."));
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
            box.append(
              make("small", "", `What Recall suggested. ${HELP_BASIS[m.basis]}`),
              make("p", "", m.say.replaceAll("**", "") || m.points.join(". ")),
            );
            body.append(box);
          } else {
            const box = make("div", `bub ${e.line.who}`);
            box.append(
              make("small", "", `${names[e.line.who]}${e.line.at !== undefined ? `, ${clockOf(e.line.at)}` : ""}`),
              make("p", "", e.line.text),
            );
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
  /** Where the open panel starts from the card's left edge, or from its right edge when it is under a button there. */
  type Spot = { left: number } | { right: number } | "middle";
  let spot: Spot = { left: 0 };
  /**
   * Measures what is open, asks the app for a place beside the card, and lets it scroll when the screen is too low for
   * all of it. A list that hangs out of its form counts, so it is never cut off.
   */
  const place = (ask = false) => {
    const pop = panels.firstElementChild as HTMLElement | null;
    wrap.classList.toggle("held", !!pop);
    if (!pop) return panel(null);
    const at = pop.scrollTop;
    pop.classList.remove("cut");
    pop.style.maxHeight = "";
    const top = pop.getBoundingClientRect().top;
    const tallest = Math.max(
      ...[pop, ...pop.querySelectorAll<HTMLElement>(".drop2")].map((n) => n.getBoundingClientRect().bottom - top),
    );
    const w = pop.offsetWidth;
    const wide = card.offsetWidth;
    const x = spot === "middle" ? (wide - w) / 2 : "left" in spot ? spot.left : wide - w - spot.right;
    const h = Math.ceil(tallest);
    if (h > most) {
      pop.classList.add("cut");
      pop.style.maxHeight = `${most}px`;
      pop.scrollTop = at;
    }
    panel({ x: Math.max(0, x), w, h }, ask);
  };
  const fill = (pop: HTMLElement, where: Spot, ask = false) => {
    spot = where;
    const was = panels.firstElementChild;
    const at = was && was.className.split(" ")[1] === pop.className.split(" ")[1] ? was.scrollTop : 0;
    panels.replaceChildren(pop);
    place(ask);
    pop.scrollTop = at;
  };
  const empty = () => {
    most = Infinity;
    panels.replaceChildren();
    place();
  };
  const unfold = (to: Open) => {
    // A question that was waiting is taken back when something else opens.
    if (to && asked) question(null);
    if (to) saidNow = null;
    // Changing the details while it counts means they are not ready yet.
    if (to === "details") stopCount();
    open = to;
    fieldChip.setAttribute("aria-expanded", String(to === "details"));
    speedChip.setAttribute("aria-expanded", String(to === "speed"));
    fadeChip.setAttribute("aria-expanded", String(to === "opacity"));
    moreButton.setAttribute("aria-expanded", String(to === "more"));
    callsButton.setAttribute("aria-expanded", String(to === "calls"));
    passChip.setAttribute("aria-expanded", String(to === "pass" || to === "buy"));
    if (!to) return empty();
    const pop = make("div", "pop");
    if (to === "calls") {
      pop.classList.add("calls");
      pop.setAttribute("role", "dialog");
      pop.setAttribute("aria-label", "Past calls");
      const none = past !== null && !past.total;
      pop.style.cssText = `width:${card.offsetWidth}px;${none ? "" : "height:472px;"}padding:0;display:flex;overflow:hidden`;
      pop.append(...callsPanel());
      // Its two lists scroll by themselves, so on a low screen it is made shorter and not cut.
      if (!none && most < 472) pop.style.height = `${most}px`;
      return fill(pop, { left: 0 });
    }
    if (to === "details") {
      pop.classList.add("det");
      pop.setAttribute("role", "dialog");
      pop.setAttribute("aria-label", "Interview details");
      pop.style.cssText = "width:586px;padding:12px 16px";
      pop.append(...detailsPanel());
      return fill(pop, { left: 53 });
    }
    if (to === "pass" || to === "buy") {
      pop.classList.add("plan");
      pop.setAttribute("role", "dialog");
      pop.setAttribute("aria-label", to === "pass" ? "Your pass" : "Buy more pass");
      pop.style.cssText = "width:338px;padding:14px 18px 14px";
      pop.append(...(to === "pass" ? passPanel() : buyPanel()));
      return fill(pop, { right: 13 });
    }
    if (to === "speed") {
      pop.setAttribute("role", "listbox");
      pop.setAttribute("aria-label", "Answer speed");
      pop.style.cssText = "width:318px";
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
      pop.style.cssText = "width:298px";
      solid.value = String(at.solid);
      solidNow.textContent = `${at.solid}%`;
      const line = make("label");
      line.style.cssText = "display:flex;align-items:center;gap:10px;padding:6px 10px";
      line.append(solid, solidNow);
      pop.append(make("div", "lab", "Opacity"), line, make("p", "txt", "Lower it to see your call through the card."));
    } else {
      pop.style.cssText = "width:338px";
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
        [`${ALT} X`, "Start or end a call"],
        [`${ALT} A`, "Help me now"],
        [`${ALT} S`, "Screenshot"],
        [`${ALT} P`, "Pause or carry on"],
        [`${ALT} W`, "Minimize or open the card"],
      ] as const)
        keys.append(make("kbd", "", k), make("span", "", what));
      const rule = make("div");
      rule.style.cssText = "border-top:1px solid var(--line2);margin:4px 6px";
      pop.append(
        make("div", "lab", "On a shared screen"),
        others,
        rule,
        make("div", "lab", "Shortcuts, in any app"),
        keys,
      );
    }
    fill(pop, to === "speed" ? { left: 251 } : { right: to === "opacity" ? 151 : 13 });
  };
  /** What is typed in the details form becomes what the next call uses. */
  const keepDraft = () => {
    saved = { ...draft, role: draft.role.trim(), topics: [...draft.topics] };
    justSaved = true;
    cvsOpen = fieldsOpen = allFields = rolesOpen = false;
    send({ details: saved, keep: true });
    drawRow();
    drawBody();
  };
  /** The computer's own file window is open for a CV. It is part of the form, not a press outside it. */
  let picking = false;
  /** They pressed outside the card and its form. Typed details are kept: only Cancel throws them away. */
  const away = () => {
    if (picking) return;
    if (asked) return question(null);
    if (saidNow) return shut();
    if (!open) return;
    if (open === "details" && !live()) {
      needing = false;
      keepDraft();
    }
    unfold(null);
  };
  // The card itself is outside the form too. While one is open, its empty parts take presses instead of moving the card.
  wrap.addEventListener("pointerdown", (e) => {
    const on = e.target as Element;
    if (e.isTrusted && panels.firstElementChild && !on.closest("button, input, .z")) away();
  });
  const escape = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    if (asked) question(null);
    else if (open) unfold(null);
    else if (saidNow) shut();
    else if (phase === "count") stopCount();
    else if (review) closeReview();
  };
  addEventListener("keydown", escape);
  beside?.addEventListener("keydown", escape);
  // The typeface can arrive after the first panel was measured.
  void beside?.document.fonts.ready.then(() => panels.firstElementChild && place());

  // ── A message that ends an action, beside the card ──────────────────────
  let saidNow: Said | null = null;
  const shut = () => {
    saidNow = null;
    empty();
  };
  const say = (s: Said) => {
    unfold(null);
    saidNow = s;
    const pop = make("div", "pop said");
    pop.setAttribute("role", s.good ? "status" : "alertdialog");
    pop.style.cssText = `width:420px;border-color:${s.good ? "var(--okline)" : "var(--bad)"}`;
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
    fill(pop, "middle");
    ok.focus();
  };

  // ── Asking before something only this person sees ───────────────────────
  const dialog = make("div", "pop a");
  dialog.setAttribute("role", "alertdialog");
  const title = make("h2");
  const why = make("p");
  const no = make("button", "big s", "Cancel");
  no.type = "button";
  const yes = make("button", "big p");
  yes.type = "button";
  const hide = make("button", "big s", "Hide it");
  hide.type = "button";
  const pick = make("div", "two");
  pick.append(no, hide, yes);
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
    close: {
      title: "Close Recall?",
      why: "",
      yes: "Close Recall",
      say: { quit: true },
    },
    closeCall: {
      title: "End this call and close Recall?",
      why: "Recall stops listening and saves how the call went. You can read it the next time you open Recall.",
      yes: "End and close",
      say: { quit: true },
    },
  } as const satisfies Record<string, { title: string; why: string; yes: string; say: FromDesk }>;
  const closeWhy = () =>
    desk?.key
      ? `${ALT} X won't work until you open Recall again. Hide it instead, and ${ALT} X brings it back.`
      : `Hide it instead to keep Recall ready. Its icon ${ALT === "Option" ? "at the top of your screen" : "near the clock"} brings it back.`;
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
      why.textContent = what === "close" ? closeWhy() : q.why;
      yes.textContent = q.yes;
      no.textContent = what === "closeCall" ? "Keep my call going" : "Cancel";
      hide.hidden = what !== "close";
      dialog.classList.toggle("three", what === "close");
      yes.classList.toggle("e", what === "end" || what === "closeCall");
    }
    if (q) fill(dialog, "middle", true);
    else if (dialog.isConnected) empty();
    // While it asks, the app keeps this window out of a shared screen even when others may see the card.
    const ends = (w: typeof asked) => w === "end" || w === "closeCall";
    if (ends(what) || ends(was)) send({ asking: ends(what) });
    (q ? no : was === "close" || was === "closeCall" ? closeButton : endButton).focus();
  };
  press(no, () => question(null));
  press(yes, () => {
    if (!asked) return;
    send(QUESTIONS[asked].say);
    if (asked === "others") question(null);
    else yes.textContent = asked === "close" ? "Closing…" : "Ending…";
  });
  press(hide, () => {
    question(null);
    send({ hide: true });
  });

  // ── Close and minimize, in the same corner in every state ───────────────
  const win = make("div", "win");
  const closeButton = icon(
    "Close Recall",
    "close",
    () => {
      stopCount();
      question(asked ? null : live() ? "closeCall" : "close");
    },
    "",
  );
  const foldButton = icon(`Minimize to a small bar (${ALT} W)`, "less", () => setSmall(true), "");
  win.append(closeButton, foldButton);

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
  const foldPp = icon("Pause", "pause", go);
  const foldAgain = icon("Refresh the connection", "again", () => send({ card: "again" }), "again");
  foldAgain.hidden = true;
  const foldOpen = icon(`Open the card (${ALT} W)`, "open", () => setSmall(false));
  const foldEnd = icon(`End call (${ALT} X)`, "end", () => question("end"), "endb");
  foldEnd.firstElementChild!.setAttribute("style", "transform:rotate(135deg)");
  fold.append(logo(), foldWaves, foldName, foldClock, foldPass, foldPp, foldAgain, foldOpen, foldEnd);
  let small = false;
  const setSmall = (to: boolean) => {
    if (to) question(null);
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
  const asSized = (on: boolean) => {
    card.classList.toggle("sized", on);
    wrap.classList.toggle("sized", on);
  };
  const shape = (size: { w: number; h: number } | null) => {
    asSized(size !== null);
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

  card.append(win, top, rev, notes, askw, row, corner);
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
      named(
        foldPp,
        v.state === "paused" ? `Carry on (${ALT} P)` : `Pause (${ALT} P)`,
        v.state === "paused" ? "play" : "pause",
      );
      foldPp.style.color = v.state === "paused" ? "var(--ok)" : "var(--iamb)";
    } else {
      foldWaves.classList.add("still");
      foldWaves.style.color = "var(--sub)";
      foldName.style.color = "var(--sub)";
      foldName.textContent =
        phase === "ended"
          ? "Call ended"
          : phase === "count"
            ? `Starting in ${count}`
            : phase === "starting"
              ? "Starting"
              : "Ready";
      foldClock.textContent = "";
      named(foldPp, phase === "count" ? "Cancel" : "Start listening", phase === "count" ? "stop" : "play");
      foldPp.style.color = "var(--ok)";
    }
    foldEnd.hidden = !v;
    foldAgain.hidden = !v?.lost;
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
  const filled = () => saved.cvId !== null && saved.role !== "";
  const cvName = (d: Details) => cvs?.find((c) => c.id === d.cvId)?.name ?? "";
  const readyText = () =>
    filled()
      ? `${justSaved ? "Details saved. " : ""}${saved.role}${cvName(saved) ? `, with ${cvName(saved)}` : ""}. Recall starts listening when you press Start, and your pass time only runs while it listens.`
      : "Add your CV and the job below, and every answer comes from your own work and fits the role.";
  const drawBody = () => {
    if (phase === "count") {
      // Drawn again for another reason, such as new pass hours, the number that is up goes on beating.
      if (body.querySelector(".count")?.getAttribute("data-n") === String(count)) return;
      const box = make("div", "center count");
      box.dataset.n = String(count);
      const beat = make("div");
      beat.setAttribute("role", "timer");
      beat.setAttribute("aria-label", `Starting in ${count}`);
      const n = make("span", "", String(count));
      n.setAttribute("aria-hidden", "true");
      beat.append(n);
      const foot = make("footer");
      const stop = make("button", "chip", "Cancel");
      stop.type = "button";
      press(stop, stopCount);
      foot.append("Your pass time has not started.", stop);
      box.append(make("p", "", "Listening starts in"), beat, foot);
      body.replaceChildren(box);
      return;
    }
    if (phase === "starting") {
      const box = make("div", "center");
      const pill = make("div", "pill");
      pill.setAttribute("role", "status");
      const w = waves(9);
      w.style.cssText = "color:var(--sub);height:18px";
      pill.append(w, "Starting…");
      box.append(pill);
      body.replaceChildren(box);
      return;
    }
    if (phase === "ready") {
      const box = make("div", "center ready");
      const start = make("button", "start");
      start.type = "button";
      start.append(picture("play"), "Start listening");
      press(start, startCall);
      const alt = make("span", "small-note");
      alt.append("or press ", make("kbd", "", `${ALT} X`), " from any app");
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
        readPast();
        callTab = "how";
        review = "one";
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
    // Where the answer came from sits at the top right, on the question's line, so the answer has all the room below.
    const top = make("div", "qline");
    if (answer.asked) top.append(make("p", "q", `Asked: ${answer.asked}`));
    if (answer.basis) {
      const own = /^From your (CV|memory)/.test(answer.basis);
      const from = make("span", own ? "from mine" : "from");
      from.append(...(own ? [picture("page")] : []), answer.basis);
      top.append(from);
    }
    if (top.childElementCount) parts.push(top);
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
      showReview(null);
      keptAnswers = [];
      shown = null;
      if (open === "speed" || open === "details") unfold(null);
      note("Recall is listening. Your pass time is counting now.", "ok", 2600);
    }
    if (v.asked !== newest?.asked) shown = null;
    const wasLost = !first && !!newest && (newest.lost || newest.broken);
    const nowLost = v.lost || v.broken;
    const hasAnswer = !!(v.say || v.points.length || v.code || keptAnswers.length);
    if (!first && !wasLost && v.lost && hasAnswer)
      note("Connection lost. This answer stays here. New ones wait until you are back online.", "bad");
    else if (wasLost && !nowLost)
      note(v.state === "paused" ? "Back online. Still paused." : "Back online. Recall is listening again.", "ok", 3000);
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

  let counting: number | undefined;
  function startCall(): void {
    if (phase === "count" || phase === "starting" || live()) return;
    if (review) closeReview();
    if (saidNow) shut();
    startSoon = false;
    // Everything that fills itself in comes first, so nobody is asked for what Recall already knows.
    if (cvs === null || !lastSeen || (saved.cvId && !saved.role && briefs.get(saved.cvId) === "reading")) {
      startSoon = true;
      if (cvs === null && cvsFailed) {
        cvsFailed = false;
        send({ list: "cvs" });
      }
      note("Getting your CV ready…", "ok", 4000);
      return;
    }
    const lacks = missing(saved);
    if (lacks) {
      if (small) setSmall(false);
      draft = { ...saved, topics: [...saved.topics] };
      needing = true;
      step = lacks;
      cvsOpen = lacks === 1;
      fieldsOpen = allFields = rolesOpen = false;
      uploadSaid = "";
      return unfold("details");
    }
    unfold(null);
    question(null);
    phase = "count";
    count = 3;
    drawAll();
    counting = window.setInterval(() => {
      if (phase !== "count") return clearInterval(counting);
      count -= 1;
      if (count) return (drawBody(), drawFold());
      clearInterval(counting);
      phase = "starting";
      drawAll();
      send({ start: true });
    }, 1000);
  }
  /** Before the count is over nothing was started, so there is nothing to undo. */
  function stopCount(): void {
    if (phase !== "count") return;
    clearInterval(counting);
    phase = "ready";
    drawAll();
  }

  // The window is never larger than what can be seen, so nothing under it is blocked.
  new ResizeObserver(() => tall(Math.ceil(wrap.offsetHeight), Math.ceil(wrap.offsetWidth))).observe(wrap);

  /*
   * The listening bars follow the real sound: the microphone and the call, whichever is louder just now. They are flat in
   * silence. Until the first word about the sound comes, such as from an older Recall, they move by themselves.
   */
  /** Never two bars alike, as a voice looks. */
  const SHAPE = [0.6, 0.85, 1, 0.75, 0.95, 0.7, 1, 0.8, 0.6];
  let loud = 0;
  let quietAt = 0;
  const hearSound = (now: number) => {
    wrap.classList.add("heard");
    // Both sides report ten times a second. The louder one holds for a moment, so a quiet side does not flatten it.
    if (now < loud && performance.now() < quietAt) return;
    loud = now;
    quietAt = performance.now() + 130;
    // On the card itself, so bars that are drawn again a moment later stand at the same height.
    SHAPE.forEach((tall, i) => {
      const up = now ? 0.2 + 0.8 * now * tall * (0.65 + 0.35 * Math.random()) : 0.2;
      wrap.style.setProperty(`--u${i + 1}`, up.toFixed(2));
    });
    clearTimeout(soundGone);
    if (now) soundGone = window.setTimeout(() => ((quietAt = 0), hearSound(0)), 350);
  };
  let soundGone: number | undefined;

  on((m: ToDesk) => {
    if ("heard" in m) return hearSound(m.heard);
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
      asSized(m.sized);
      if (!wrap.isConnected) {
        document.body.append(wrap);
        send({ list: "cvs" });
      }
      paint();
      drawAll();
      if (open === "pass" || open === "buy") unfold(open);
    } else if ("view" in m) {
      if (m.sized !== undefined) asSized(m.sized);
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
      quiet();
      showReview(null);
      othersNow = undefined;
      question(null);
      if (small) setSmall(false);
      drawAll();
    } else if ("said" in m) {
      if (phase === "starting" || phase === "count") phase = "ready";
      question(null);
      drawAll();
      say(m.said);
    } else if ("ask" in m) {
      if (m.ask === "end" || othersNow) question(m.ask);
    } else if ("most" in m) {
      if (m.most === most) return;
      most = m.most;
      if (open === "calls") unfold("calls");
      else if (panels.firstElementChild) place();
    } else if ("clear" in m) wrap.style.visibility = panels.style.visibility = m.clear ? "hidden" : "visible";
    else if ("cvs" in m) {
      cvsFailed = m.cvs === null;
      if (cvsFailed && startSoon) {
        startSoon = false;
        say({
          good: false,
          title: "Couldn't start the call",
          text: "Recall did not answer. Check your connection and try again.",
          act: "again",
        });
      }
      if (m.cvs) cvs = m.cvs;
      prepare();
      if (open === "details") unfold("details");
      if (startSoon) startCall();
    } else if ("brief" in m) {
      const { id, brief, failed } = m.brief;
      briefs.set(id, brief ?? { failed: failed ?? "This CV could not be read." });
      if (brief && draft.cvId === id && open === "details") draft = filledFrom(draft, brief);
      prepare();
      if (open === "details") unfold("details");
      if (startSoon) startCall();
    } else if ("last" in m) {
      // What they have saved since the card opened is newer.
      if (m.last && !lastSeen && !justSaved) saved = { ...m.last, company: saved.company };
      lastSeen = true;
      prepare();
      if (startSoon) startCall();
    } else if ("topics" in m) {
      jobTopics.set(m.topics.key, m.topics.list);
      if (open === "details" && step === 3) unfold("details");
    } else if ("press" in m) {
      if (m.press === "start") return startCall();
      if (m.press === "away") return away();
      if (m.press === "fold") return setSmall(!small);
      if (small) setSmall(false);
      typed.focus();
    } else if ("uploaded" in m) {
      uploading = false;
      uploadSaid = "";
      cvs = [m.uploaded, ...(cvs ?? []).filter((c) => c.id !== m.uploaded.id)];
      pickCv(m.uploaded.id);
    } else if ("past" in m) {
      past = m.past;
      pastSaid = "";
      const seen = new Set(pastList.map((c) => c.id));
      pastList = [...pastList, ...m.past.items.filter((c) => !seen.has(c.id))];
      if (!openId && pastList[0]) openPast(pastList[0].id);
      else drawCalls();
    } else if ("pastCall" in m) {
      if (m.pastCall.id !== openId) return;
      openCall = m.pastCall;
      drawCalls();
    } else if ("pastFailed" in m) {
      pastSaid = m.pastFailed;
      drawCalls();
    } else if ("deleted" in m) {
      pastList = pastList.filter((c) => c.id !== m.deleted);
      if (past) past = { ...past, total: Math.max(0, past.total - 1) };
      openId = null;
      openCall = null;
      deleting = false;
      callSaid = "Call deleted";
      // The list says it was deleted, and what is left.
      if (review) review = "list";
      if (pastList[0]) openPast(pastList[0].id, true);
      else drawCalls();
    } else if ("uploadFailed" in m) {
      uploading = false;
      uploadSaid = m.uploadFailed;
      if (open === "details") unfold("details");
    }
  });
})();
