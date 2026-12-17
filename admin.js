const SUPABASE_URL = "https://jivwhvrrihwevlcleaat.supabase.co";

const SUPABASE_KEY = "sb_publishable_kFPqa5wRD4-OuA51LjGk4g_cVPOnC4v";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

let currentUser = null;
let editingId = null;

const $ = id => document.getElementById(id);

async function checkAdmin(user) {
  const { data, error } = await db
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !data) {
    await db.auth.signOut();
    throw new Error("You are not an authorized admin.");
  }

  currentUser = user;
  $("loginSection").hidden = true;
  $("dashboard").hidden = false;
  await loadProducts();
}

$("loginBtn").addEventListener("click", async () => {
  const email = $("email").value.trim();
  const password = $("password").value;

  $("loginMessage").textContent = "Checking login...";

  const { data, error } = await db.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    $("loginMessage").textContent = error.message;
    return;
  }

  try {
    await checkAdmin(data.user);
  } catch (e) {
    $("loginMessage").textContent = e.message;
  }
});

$("logoutBtn").addEventListener("click", async () => {
  await db.auth.signOut();
  location.reload();
});

async function loadProducts() {
  const { data, error } = await db
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    $("productsList").textContent = error.message;
    return;
  }

  $("productsList").innerHTML = "";

  if (!data.length) {
    $("productsList").textContent = "No products added yet.";
    return;
  }

  data.forEach(product => {
    const item = document.createElement("div");
    item.className = "product";

    const name = document.createElement("h3");
    name.textContent = product.name;

    const details = document.createElement("p");
    details.textContent =
      `Price: ₹${product.price} | Stock: ${product.stock}`;

    item.append(name, details);

    if (product.image_url) {
      const img = document.createElement("img");
      img.src = product.image_url;
      img.alt = product.name;
      item.prepend(img);
    }

    const edit = document.createElement("button");
    edit.textContent = "Edit";
    edit.onclick = () => editProduct(product);

    const del = document.createElement("button");
    del.textContent = "Delete";
    del.className = "danger";
    del.onclick = () => deleteProduct(product.id);

    item.append(edit, del);
    $("productsList").append(item);
  });
}

function editProduct(product) {
  editingId = product.id;

  $("productName").value = product.name || "";
  $("description").value = product.description || "";
  $("price").value = product.price;
  $("stock").value = product.stock;
  $("category").value = product.category || "";

  $("saveBtn").textContent = "Update Product";
  $("cancelEditBtn").hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

$("cancelEditBtn").addEventListener("click", resetForm);

function resetForm() {
  editingId = null;
  $("productForm").reset();
  $("saveBtn").textContent = "Add Product";
  $("cancelEditBtn").hidden = true;
  $("formMessage").textContent = "";
}

$("productForm").addEventListener("submit", async event => {
  event.preventDefault();

  $("saveBtn").disabled = true;
  $("formMessage").textContent = "Saving product...";

  try {
    const name = $("productName").value.trim();
    const description = $("description").value.trim();
    const price = Number($("price").value);
    const stock = Number($("stock").value);
    const category = $("category").value.trim();
    const file = $("productImage").files[0];

    if (!name || !Number.isFinite(price) || price < 0 ||
        !Number.isInteger(stock) || stock < 0) {
      throw new Error("Please enter valid product details.");
    }

    let image_url = null;

    if (file) {
      if (!file.type.startsWith("image/")) {
        throw new Error("Please select an image file.");
      }

      if (file.size > 5 * 1024 * 1024) {
        throw new Error("Image must be smaller than 5 MB.");
      }

      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${currentUser.id}/${Date.now()}-${safeName}`;

      const { error: uploadError } = await db.storage
        .from("product-images")
        .upload(path, file);

      if (uploadError) throw uploadError;

      const { data: urlData } = db.storage
        .from("product-images")
        .getPublicUrl(path);

      image_url = urlData.publicUrl;
    }

    const product = { name, description, price, stock, category };

    if (image_url) product.image_url = image_url;

    let result;

    if (editingId) {
      result = await db.from("products")
        .update(product)
        .eq("id", editingId);
    } else {
      result = await db.from("products").insert(product);
    }

    if (result.error) throw result.error;

    $("formMessage").textContent = "Product saved successfully!";
    resetForm();
    await loadProducts();

  } catch (error) {
    $("formMessage").textContent = error.message;
  } finally {
    $("saveBtn").disabled = false;
  }
});

async function deleteProduct(id) {
  if (!confirm("Are you sure you want to delete this product?")) return;

  const { error } = await db
    .from("products")
    .delete()
    .eq("id", id);

  if (error) {
    alert(error.message);
    return;
  }

  await loadProducts();
}

async function startApp() {
  const { data, error } = await db.auth.getSession();

  if (error) {
    $("loginMessage").textContent = error.message;
    return;
  }

  if (data.session) {
    try {
      await checkAdmin(data.session.user);
    } catch (e) {
      $("loginMessage").textContent = e.message;
    }
  }
}

startApp();
