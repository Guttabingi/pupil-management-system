
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

export const askGroq = async (question) => {
    const apiKey = process.env.GROQ_API_KEY;
    const model = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';

    if (!apiKey) {
        throw new Error('Groq API key is not configured');
    }

    const response = await fetch(GROQ_API_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
            model,
            messages: [
                {
                    role: 'system',
                    content: `You are the AI assistant for a school Pupil Management System.

Help staff understand how to use the system and provide general school administration guidance.

Important restrictions:
- Do not request, access, reveal or invent pupil personal records.
- Do not provide individual pupil financial information.
- Do not claim to have accessed the school's database.
- Never ask staff to share passwords, tokens or confidential information.
- Give clear, practical and professional answers.`
                },
                {
                    role: 'user',
                    content: question
                }
            ],
            temperature: 0.5,
            max_tokens: 700
        })
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error?.message || 'Groq API request failed');
    }

    const answer = data.choices?.[0]?.message?.content;

    if (!answer) {
        throw new Error('Groq returned an empty response');
    }

    return {
        answer,
        model: data.model
    };
};
