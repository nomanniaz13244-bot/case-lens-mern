const fs = require('fs');
let c = fs.readFileSync('C:/Users/SUN RISE/OneDrive/Desktop/CASE_LENS (1)/client/src/pages/CaseDetail.jsx', 'utf8');

// Find the position of chatHistory.map
const r1 = c.indexOf('chatHistory.map');
console.log('Found chatHistory.map at position:', r1);

// Get the old block - from chatHistory.map to the closing )))
const oldBlock = c.substring(r1, r1 + 1500);
console.log('Old block starts with:', JSON.stringify(oldBlock.substring(0, 50)));

// The new block - replacing the chatHistory.map section
const newBlock = `            {chatHistory.map((msg, idx) => {
    const isStarred = msg.isStarred;
    const isAI = msg.role === 'ai';

    const borderClass = isAI
      ? isStarred
        ? 'border-yellow-500/50 bg-yellow-50/20'
        : 'border-gray-200'
      : msg.role === 'user'
      ? 'bg-black text-white'
      : 'bg-white border border-gray-200 text-black';

    return (
      <div key={idx} className={`flex ${isAI ? 'justify-start' : 'justify-end'}`}>
        <div className={`max-w-[85%] p-3 rounded-xl text-sm leading-relaxed whitespace-pre-wrap ${borderClass}`}>
          {isAI ? (
            <ReactMarkdown
              components={{
                h1: ({node, ...props}) => <h1 className="text-lg font-bold mb-2 mt-4 text-black" {...props} />,
                h2: ({node, ...props}) => <h2 className="text-md font-bold mb-2 mt-3 text-black" {...props} />,
                h3: ({node, ...props}) => <h3 className="text-sm font-bold mb-2 mt-2 text-black" {...props} />,
                strong: ({node, ...props}) => <strong className="font-bold text-black" {...props} />,
                ul: ({node, ...props}) => <ul className="list-disc pl-5 mb-3 space-y-1" {...props} />,
                ol: ({node, ...props}) => <ol className="list-decimal pl-5 mb-3 space-y-1" {...props} />,
                li: ({node, ...props}) => <li className="text-gray-700" {...props} />,
                p: ({node, ...props}) => <p className="mb-3 text-gray-700 leading-relaxed" {...props} />,
                // TABLE FORMATTING ADDED HERE
                table: ({node, ...props}) => (
                  <div className="overflow-x-auto my-4 border border-gray-200 rounded-lg">
                    <table className="min-w-full divide-y divide-gray-200" {...props} />
                  </div>
                ),
                thead: ({node, ...props}) => <thead className="bg-gray-50" {...props} />,
                tbody: ({node, ...props}) => <tbody className="divide-y divide-gray-200" {...props} />,
                tr: ({node, ...props}) => <tr {...props} />,
                th: ({node, ...props}) => <th className="px-4 py-3 text-left text-xs font-bold text-gray-700" {...props} />,
                td: ({node, ...props}) => <td className="px-4 py-3 text-sm text-gray-600" {...props} />,
              }}
            >
              {msg.text || ''}
            </ReactMarkdown>
          ) : (
            <p className="whitespace-pre-wrap">{msg.text}</p>
          )}
          {isAI && (
            <div className="absolute right-2 top-2 hover:cursor-pointer">
              <svg
                className={`star-icon ${isStarred ? 'text-yellow-400' : 'text-gray-300 hover:text-yellow-400 transition-colors'}`}
                viewBox="0 0 24 24"
                onClick={() => toggleStar(idx, isAI)}
              >
                <path
                  fill={isStarred ? 'currentColor' : 'none'}
                  d="M12 17.27L18.18 21l-1.64-7.03L22 9.27l-7.19 2.1L12 2 2.81 9.18L9 19.27l-1.63-7.03L4.78 6.42l1.5 1.05L12 17.27z"
                />
              </svg>
            </div>
          )}
        </div>
      </div>
    );
  })}`;

if (c.includes(oldBlock)) {
  c = c.replace(oldBlock, newBlock);
  fs.writeFileSync('C:/Users/SUN RISE/OneDrive/Desktop/CASE_LENS (1)/client/src/pages/CaseDetail.jsx', c);
  console.log('Replacement successful!');
} else {
  console.log('Old block not found! Trying alternative approach...');
  // Try to find and replace using a different method
  const lines = c.split('\n');
  let startIdx = -1;
  let endIdx = -1;
  lines.forEach((line, i) => {
    if (line.includes('chatHistory.map') && startIdx === -1) {
      startIdx = i;
    }
    if (startIdx !== -1 && line.includes(')))') {
      endIdx = i;
      return; // stop after first match
    }
  });
  console.log('Start line:', startIdx, 'End line:', endIdx);
  if (startIdx !== -1 && endIdx !== -1) {
    const newLines = [];
    lines.slice(0, startIdx).forEach(line => newLines.push(line));
    newLines.push(newBlock.split('\n').map(l => '            ' + l).join('\n'));
    newLines.push('            ))}');
    newLines.push('          })}');
    // This is getting complicated, let's just print what we have
    fs.writeFileSync('C:/temp/current_content.txt', c);
    console.log('Wrote current content to temp file for debugging');
  }
}
