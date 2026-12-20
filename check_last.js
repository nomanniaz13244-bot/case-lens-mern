const fs = require('fs');
const c = fs.readFileSync('./controllers/aiController.js', 'utf8');
const lines = c.split('\n');
console.log('Last line index:', lines.length - 1);
console.log('Last line content:', JSON.stringify(lines[lines.length - 1]));
console.log('Second to last:', JSON.stringify(lines[lines.length - 2]));
console.log('Line 1162 exists:', lines[1161] !== undefined);