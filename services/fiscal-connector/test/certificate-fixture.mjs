import forge from 'node-forge';
export function fixture(cnpj='12345678000199',expired=false){
 const pair=forge.pki.rsa.generateKeyPair(2048),cert=forge.pki.createCertificate();cert.publicKey=pair.publicKey;cert.serialNumber='01';cert.validity.notBefore=new Date(Date.now()-86400000);cert.validity.notAfter=new Date(Date.now()+(expired?-1000:86400000));const attrs=[{name:'commonName',value:'Synthetic certificate test only'}];cert.setSubject(attrs);cert.setIssuer(attrs);
 const a=forge.asn1;
 const san=a.create(a.Class.UNIVERSAL,a.Type.SEQUENCE,true,[a.create(a.Class.CONTEXT_SPECIFIC,0,true,[a.create(a.Class.UNIVERSAL,a.Type.OID,false,a.oidToDer('2.16.76.1.3.3').getBytes()),a.create(a.Class.CONTEXT_SPECIFIC,0,true,[a.create(a.Class.UNIVERSAL,a.Type.UTF8,false,cnpj)])])]);
 cert.setExtensions([{name:'basicConstraints',cA:false},{name:'keyUsage',digitalSignature:true,keyEncipherment:true},{name:'extKeyUsage',clientAuth:true},{id:'2.5.29.17',value:a.toDer(san).getBytes()}]);cert.sign(pair.privateKey,forge.md.sha256.create());const p12=forge.pkcs12.toPkcs12Asn1(pair.privateKey,[cert],'fixture-only',{algorithm:'3des'});return Buffer.from(a.toDer(p12).getBytes(),'binary');
}
