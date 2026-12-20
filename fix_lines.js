const fs = require('fs');
let content = fs.readFileSync('./controllers/aiController.js', 'utf8');

// Normalize line endings: replace \r\n or \r with \n
content = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

fs.writeFileSync('./controllers/aiController.js', content);
console.log('Line endings fixed');

// Verify
const c = fs.readFileSync('./controllers/aiController.js', 'utf8');
const lines = c.split('\n');
console.log('Total lines after fix:', lines.length);
console.log('Last line:', JSON.stringify(lines[lines.length - 1]));
console.log('Line 1162 exists:', lines[1161] !== undefined);