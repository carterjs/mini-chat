<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { page } from '$app/stores';
	import { wsStore } from '$lib/stores/websocket';
	import { goto } from '$app/navigation';

	let { room } = $page.params;
	let ws = $derived($wsStore);
	let currentUser = $state<any>(null);
	let inputText = $state('');
	let messagesContainer: HTMLDivElement;

	// Auto-scroll to bottom when new messages arrive
	$effect(() => {
		if (messagesContainer && ws.messages.length > 0) {
			setTimeout(() => {
				messagesContainer.scrollTop = messagesContainer.scrollHeight;
			}, 0);
		}
	});

	onMount(async () => {
		// Check auth
		try {
			const response = await fetch('/api/auth/user');
			if (!response.ok) {
				// Not authenticated, redirect to home
				goto('/');
				return;
			}
			currentUser = await response.json();
		} catch (err) {
			goto('/');
			return;
		}

		// Connect to room
		wsStore.connect(room);
	});

	onDestroy(() => {
		wsStore.disconnect();
	});

	function sendMessage() {
		if (!inputText.trim()) return;

		wsStore.sendMessage(inputText.trim());
		inputText = '';
	}

	function handleKeyDown(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			sendMessage();
		}
	}
</script>

<article class="chat-screen">
	<header class="header">
		<div class="container">
			<h1 class="header__room">{ws.room || room}</h1>
			{#if ws.topic}
				<p class="header__topic">{ws.topic}</p>
			{/if}
		</div>
	</header>

	<div class="main">
		<div class="container" bind:this={messagesContainer} style="overflow-y: auto; flex: 1;">
			{#if !ws.connected}
				<div class="message message--event">
					Connecting...
				</div>
			{:else if ws.error}
				<div class="message message--error">
					{ws.error}
				</div>
			{/if}

			{#each ws.messages as message (message.id)}
				{#if message.userId === 'system'}
					<div class="message message--event">
						{message.content}
					</div>
				{:else}
					<div class="message message--chat">
						<div
							class="message__bubbles"
							class:message__bubbles--self={message.userId === currentUser?.id}
						>
							<span
								class="message__sender"
								class:message__sender--self={message.userId === currentUser?.id}
							>
								{message.userName}
							</span>
							<div class="message__bubble">
								{message.content}
							</div>
						</div>
					</div>
				{/if}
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
				onkeydown={handleKeyDown}
			></span>
			<button
				class="button textbox__button"
				onclick={sendMessage}
				disabled={!ws.connected}
			>
				send
			</button>
		</div>
	</div>
</article>
