from PIL import Image

# Open the source image
img = Image.open('logo.png')
print(f"Original size: {img.size}, Mode: {img.mode}")

# Convert to RGBA if needed
if img.mode != 'RGBA':
    img = img.convert('RGBA')

# Create properly sized icons
sizes = [16, 48, 128]
for size in sizes:
    resized = img.resize((size, size), Image.LANCZOS)
    filename = f'icon{size}.png'
    resized.save(filename, 'PNG')
    print(f"Created {filename}")

print("Done! Icons created successfully.")
