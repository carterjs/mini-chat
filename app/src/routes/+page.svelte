<script lang="ts">
	let room = $state('');
	let topic = $state('');
	let messages = $state<Array<{id: string, sender: string, content: string, isSelf: boolean}>>([]);
	let inputText = $state('');

	// Placeholder - will connect to WebSocket later
	function sendMessage() {
		if (!inputText.trim()) return;

		messages.push({
			id: crypto.randomUUID(),
			sender: 'You',
			content: inputText,
			isSelf: true
		});

		inputText = '';
	}
</script>

<article class="chat-screen">
	<header class="header">
		<div class="container">
			<h1 class="header__room">{room}</h1>
			<p class="header__topic">{topic}</p>
		</div>
	</header>

	<div class="container">
		<div id="messages">
			{#each messages as message (message.id)}
				<div class="message message--chat">
					<div class="message__bubbles" class:message__bubbles--self={message.isSelf}>
						<span class="message__sender" class:message__sender--self={message.isSelf}>
							{message.sender}
						</span>
						<div class="message__bubble">
							{message.content}
						</div>
					</div>
				</div>
			{/each}
		</div>
	</div>

	<div class="textbox">
		<div class="container">
			<span
				class="textbox__input"
				contenteditable="true"
				bind:textContent={inputText}
				placeholder="message or command"
				onkeydown={(e) => {
					if (e.key === 'Enter' && !e.shiftKey) {
						e.preventDefault();
						sendMessage();
					}
				}}
			></span>
			<button class="button textbox__button" onclick={sendMessage}>send</button>
		</div>
	</div>
</article>
