/* Generate public update metadata after the APKs to publish have been signed and verified. */
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),{execFileSync}=require('node:child_process');
require('../app-updates.js');
const {release,newer}=globalThis.DeliveryAppUpdates;
const roles=['admin','captain'];
const versionNamePattern=/versionName\s+"([0-9]+\.[0-9]+\.[0-9]+)"/;
const versionCodePattern=/versionCode\s+(\d+)/;
const commitPattern=/^[a-f0-9]{40}$/;

function appVersion(gradle,role){
  const defaults=gradle.match(/^\s*defaultConfig\s*\{([^{}]*)/m)?.[1]??gradle;
  const flavor=gradle.match(new RegExp('^\\s*'+role+'\\s*\\{([^{}]*)','m'))?.[1]??'';
  const versionName=(flavor.match(versionNamePattern)??defaults.match(versionNamePattern))?.[1];
  const versionCode=Number((flavor.match(versionCodePattern)??defaults.match(versionCodePattern))?.[1]);
  if(!versionName||!Number.isSafeInteger(versionCode)||versionCode<=0||versionCode>2147483647)throw Error('Invalid '+role+' version');
  return {versionName,versionCode};
}

function prepare({directory,sourceCommit,notes,gradle,role,previous}){
  if(!commitPattern.test(sourceCommit)||typeof notes!=='string'||notes.length>2000)throw Error('Invalid release source or notes');
  if(role&&(!roles.includes(role)||!previous))throw Error('An app-only release requires a role and the previous manifest');
  const apps={};
  for(const appRole of roles){
    const prior=previous&&release(previous,appRole);
    if(previous&&!prior)throw Error('Invalid previous '+appRole+' release');
    if(role&&role!==appRole){
      apps[appRole]={...prior,sourceCommit:prior.sourceCommit??previous.sourceCommit};
      continue;
    }
    const {versionName,versionCode}=appVersion(gradle,appRole);
    if(prior&&(versionCode<=prior.versionCode||!newer(versionName,prior.versionName)))throw Error('Expected a newer '+appRole+' release');
    const filename='Delivery-'+(appRole==='admin'?'Admin':'Captain')+'-'+versionName+'.apk';
    const bytes=fs.readFileSync(path.join(directory,filename));
    if(bytes.length<=0||bytes.length>100*1024*1024)throw Error('Invalid APK size');
    apps[appRole]={
      packageName:'app.hhyyw.'+appRole,versionCode,versionName,minSdk:23,size:bytes.length,
      sha256:createHash('sha256').update(bytes).digest('hex'),
      url:'https://github.com/louay1992/mahmoud/releases/download/android-v'+versionName+'/'+filename,
      sourceCommit,notes,
    };
  }
  return {schema:1,sourceCommit,generatedAt:new Date().toISOString(),apps};
}
module.exports={prepare};
if(require.main===module){
 const args=process.argv.slice(2),get=(flag,fallback)=>args.includes(flag)?args[args.indexOf(flag)+1]:fallback;
 const root=path.resolve(__dirname,'..'),directory=path.resolve(get('--apks',path.join(root,'artifacts'))),output=path.resolve(get('--output',path.join(root,'artifacts/android-release')));
 const notesFile=get('--notes-file'),role=get('--role'),previousFile=get('--previous');
 const notes=notesFile?fs.readFileSync(notesFile,'utf8').trim():'تحديثات وتحسينات للتطبيق.';
 const sourceCommit=get('--source',execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim());
 const previous=previousFile?JSON.parse(fs.readFileSync(previousFile,'utf8')):undefined;
 const manifest=prepare({directory,sourceCommit,notes,role,previous,gradle:fs.readFileSync(path.join(root,'android/app/build.gradle'),'utf8')});
 const publishedRoles=role?[role]:roles;
 const title=publishedRoles.map(appRole=>(appRole==='admin'?'الإداري ':'الكابتن ')+manifest.apps[appRole].versionName).join('، ');
 fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'latest.json'),JSON.stringify(manifest,null,2)+'\n');
 fs.writeFileSync(path.join(output,'release-notes.md'),'تحديث Android للإصدار '+title+'\n\n'+notes+'\n\nمصدر البناء `'+sourceCommit+'`\n\nيتطلب التثبيت تأكيد Android، وتبقى بيانات التطبيق محفوظة.\n');
 console.log('Prepared Android release for '+sourceCommit+' in '+output);
}
