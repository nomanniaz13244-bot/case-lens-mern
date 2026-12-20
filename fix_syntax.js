const fs = require('fs');
let c = fs.readFileSync('./controllers/aiController.js', 'utf8');
// Replace the broken line
c = c.replace('};\n// DEFAULT CASE CHAT WELCOME', '}\n// DEFAULT CASE CHAT WELCOME');
fs.writeFileSync('./controllers/aiController.js', c);
console.log('Fixed syntax');