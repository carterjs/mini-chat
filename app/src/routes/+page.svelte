<script lang="ts">
	import { onMount } from 'svelte';
	import AuthScreen from '$lib/components/AuthScreen.svelte';

	let isAuthenticated = $state(false);
	let loading = $state(true);
	let room = $state('');

	onMount(async () => {
		// Check if user is authenticated
		try {
			const response = await fetch('/api/auth/user');
			if (response.ok) {
				isAuthenticated = true;
			}
		} catch (err) {
			console.error('Auth check failed:', err);
		} finally {
			loading = false;
		}
	});
</script>

{#if loading}
	<div class="loading-screen">
		<div class="loading-screen__wrapper">
			<div class="loading-screen__spinner"></div>
			<p class="loading-screen__text">Loading...</p>
		</div>
	</div>
{:else if !isAuthenticated}
	<AuthScreen />
{:else}
	<article class="name-form-screen">
		<div class="name-form-screen__wrapper">
			<h2 class="name-form-screen__heading">Join a room</h2>
			<p class="name-form-screen__description">
				Enter a room name to start chatting
			</p>

			<form class="form" onsubmit={(e) => { e.preventDefault(); if (room) window.location.href = `/r/${encodeURIComponent(room)}`; }}>
				<label for="room" class="form__label">Room name:</label>
				<div class="form__box">
					<input
						type="text"
						id="room"
						class="form__input"
						placeholder="my-room"
						bind:value={room}
					/>
					<button type="submit" class="button button--filled">
						join
					</button>
				</div>
			</form>

			<p style="margin-top: 2rem; text-align: center; color: #aaa; font-size: 0.9rem;">
				Or share a room link like: <br/>
				<code style="color: #3bbbbb;">{window.location.origin}/r/your-room-name</code>
			</p>
		</div>
	</article>
{/if}
