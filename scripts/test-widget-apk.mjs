import {execFileSync} from 'node:child_process';import path from 'node:path';import assert from 'node:assert/strict';
const apk=process.argv[2];if(!apk)throw Error('Pass the compiled APK path.');const sdk=process.env.ANDROID_HOME??process.env.ANDROID_SDK_ROOT;if(!sdk)throw Error('Set ANDROID_HOME to inspect the compiled resources.');
const aapt=path.join(sdk,'build-tools/36.0.0',process.platform==='win32'?'aapt2.exe':'aapt2');
for(const widget of ['routinetoday','routinecountdown']){const xml=execFileSync(aapt,['dump','xmltree',apk,'--file',`res/xml/widgetprovider_${widget}.xml`],{encoding:'utf8'});assert(/widgetCategory.*0x0*9\b/.test(xml),widget+' must include HOME_SCREEN (1) and NOT_KEYGUARD (8) in the compiled resource.');}
console.log('PASS compiled APK exposes both widgets on home screens and opts out of lock screens.');
