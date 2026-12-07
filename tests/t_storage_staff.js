// Storage y Firestore tienen que dejar fuera a la MISMA gente (6-dic-2026).
// Firestore ya sacaba al dueño de un concesionario aliado (rol 'Aliado') y al empleado
// suspendido o eliminado; storage.rules se había quedado con la cuenta vieja ("tiene ficha
// en /usuarios") y los dos podían leer, pisar y borrar cédulas, contratos y comprobantes.
// Esta prueba es de texto (el emulador de Storage pide Java): comprueba que la cuenta de
// storage.rules lleve las mismas condiciones que esStaff() de firestore.rules y que ninguna
// regla vuelva a abrir el Storage con solo tener ficha.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (l, v) => { if (v) { pass++; console.log('OK   ' + l); } else { fail++; console.log('FALLA ' + l); } };
const sinComentarios = t => t.replace(/\/\/.*$/mg, '');
const st = sinComentarios(fs.readFileSync(path.join(ROOT, 'storage.rules'), 'utf8'));
const fr = sinComentarios(fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8'));

const cuerpo = (txt, nombre) => { const m = new RegExp('function ' + nombre + '\\(\\)\\s*\\{([\\s\\S]*?)\\n\\s*\\}').exec(txt); return m ? m[1] : ''; };
const stStaff = cuerpo(st, 'esStaff'), frStaff = cuerpo(fr, 'esStaff');

ok('storage.rules tiene su esStaff()', !!stStaff);
ok('firestore.rules sigue teniendo esStaff()', !!frStaff);

// Cada condición que Firestore le pide al staff, Storage también la pide
const CONDICIONES = [
  ['suspendido', /get\('suspendido',\s*false\)\s*!=\s*true/],
  ['eliminado', /get\('eliminado',\s*false\)\s*!=\s*true/],
  ['rol Aliado', /get\('rol',\s*''\)\s*!=\s*'Aliado'/],
];
CONDICIONES.forEach(([nombre, re]) => {
  ok('Firestore deja fuera: ' + nombre, re.test(frStaff));
  ok('Storage deja fuera: ' + nombre, re.test(stStaff));
});
ok('Storage sigue sin aceptar la sesión anónima', /sign_in_provider\s*!=\s*'anonymous'/.test(stStaff));
ok('Storage sigue pidiendo la ficha en /usuarios', /firestore\.exists\(\/databases\/\(default\)\/documents\/usuarios\/\$\(request\.auth\.uid\)\)/.test(stStaff));

// Fuera de esStaff() nadie vuelve a entrar con solo tener ficha
const resto = st.replace(stStaff, '');
ok('ninguna regla abre el Storage con solo tener ficha en /usuarios', !/documents\/usuarios\//.test(resto));
ok('la regla general pasa por esStaff()', /match \/\{allPaths=\*\*\}\s*\{\s*allow read, write: if esStaff\(\);/.test(st));
ok('leer los comprobantes de un cliente pasa por esStaff() o por la sesión de ese cliente',
  /allow read: if request\.auth != null\s*&&\s*\(\s*esStaff\(\)\s*\|\|\s*firestore\.get\(\/databases\/\(default\)\/documents\/sesiones_cliente\/\$\(request\.auth\.uid\)\)\.data\.clienteId == clienteId/.test(st));
ok('el cliente sigue subiendo solo a su carpeta, imagen o PDF de hasta 8 MB',
  /match \/comprobantes\/\{clienteId\}\/\{fileName\}/.test(st) && /request\.resource\.size < 8 \* 1024 \* 1024/.test(st) && /contentType\.matches\('image\/\.\*\|application\/pdf'\)/.test(st));
// Las llaves abren y cierran parejo (un error de sintaxis aquí Firebase lo rechaza al publicar)
ok('las llaves y los paréntesis de storage.rules cierran parejo',
  (st.match(/\{/g) || []).length === (st.match(/\}/g) || []).length && (st.match(/\(/g) || []).length === (st.match(/\)/g) || []).length);

console.log(''); console.log(pass + ' pruebas OK, ' + fail + ' fallas'); if (fail) process.exitCode = 1;
