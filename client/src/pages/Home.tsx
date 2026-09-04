import useProfile from '../hooks/useProfile'
import LoadingModal from '../components/loading_modal.tsx';

export default function Home() {
    if (!localStorage.getItem('user')) {
        window.location.href = '/';
    }
   const { username, loading } = useProfile();

    return (
        <div>
        <section id="home">
            <h2>Welcome to DnD Character Creator!</h2>
            <h2>{username}</h2>
            <p>
                This is a web application designed to help you create and manage your Dungeons & Dragons characters. Whether you're a seasoned player or new to the game, our character creation tool will guide you through the process step by step.
            </p>
            <p>
                This site will allow you to generate and create dnd characters with dynamic backstories and stats based off desired attributes.
            </p>
        </section> 
        <LoadingModal isOpen={loading} description="Loading profile..." />
        </div>
    )
}